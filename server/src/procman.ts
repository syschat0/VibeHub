import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { LOGS_DIR, DATA_DIR, MAX_RUNS_PER_PROJECT } from './config.js';
import type { ProjectYaml, RunMode, RunStatus, RunMeta, OrphanProc } from './types.js';

const RUNNING_FILE = path.join(DATA_DIR, 'running.json');
const LOG_BUFFER_MAX = 1000;
/** 프로세스 종료 후 stdio flush를 기다리는 최대 시간 */
const FLUSH_GRACE_MS = 2000;

interface Proc {
  info: RunStatus & { projectId: string; logBase: string };
  child: ChildProcess;
  buffer: string[];
  listeners: Set<(event: string, data: string) => void>;
  stopping: boolean;
}

const running = new Map<string, Proc>();

/** 포트/호스트 주입 가능 여부 판정 */
export function portInjectable(yaml?: ProjectYaml): boolean {
  if (!yaml?.commands?.dev) return false;
  return !!yaml.inject?.port?.env || yaml.commands.dev.includes('{port}');
}

export function hostInjectable(yaml?: ProjectYaml): boolean {
  if (!yaml?.commands?.dev) return false;
  return !!yaml.inject?.host?.env || yaml.commands.dev.includes('{host}');
}

export function lanIp(): string | undefined {
  for (const infos of Object.values(os.networkInterfaces())) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) return info.address;
    }
  }
  return undefined;
}

function persistRunning() {
  const items = [...running.values()].map((p) => ({
    projectId: p.info.projectId,
    pid: p.info.pid,
    port: p.info.port,
    command: p.info.command,
    startedAt: p.info.startedAt,
  }));
  fs.writeFileSync(RUNNING_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function projectLogDir(projectId: string): string {
  const dir = path.join(LOGS_DIR, projectId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function pruneOldRuns(projectId: string) {
  const dir = projectLogDir(projectId);
  const bases = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.log'))
    .map((f) => f.replace(/\.log$/, ''))
    .sort()
    .reverse();
  for (const base of bases.slice(MAX_RUNS_PER_PROJECT)) {
    for (const ext of ['.log', '.meta.json']) {
      try {
        fs.unlinkSync(path.join(dir, base + ext));
      } catch {
        // 이미 없으면 무시
      }
    }
  }
}

export interface StartOptions {
  mode: RunMode;
  port?: number;
}

export function isRunning(projectId: string): RunStatus | undefined {
  const p = running.get(projectId);
  return p ? { ...p.info } : undefined;
}

/**
 * 개발 서버를 실행한다. 포트 검증(빈 포트 확인)은 호출자(라우트)에서 수행한다.
 */
export function start(projectId: string, projectDir: string, yaml: ProjectYaml, opts: StartOptions): RunStatus {
  if (running.has(projectId)) throw Object.assign(new Error('이미 실행 중입니다.'), { code: 'already-running' });
  const devCmd = yaml.commands?.dev;
  if (!devCmd) throw Object.assign(new Error('commands.dev가 정의되어 있지 않습니다.'), { code: 'no-dev-command' });

  const mode = opts.mode;
  const host = mode === 'external' ? '0.0.0.0' : '127.0.0.1';
  const port = opts.port ?? yaml.service?.port;

  let command = devCmd;
  const env: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: '0' };
  if (command.includes('{port}')) {
    if (port === undefined) throw Object.assign(new Error('명령에 {port}가 있지만 포트가 정해지지 않았습니다.'), { code: 'no-port' });
    command = command.replaceAll('{port}', String(port));
  }
  if (command.includes('{host}')) command = command.replaceAll('{host}', host);
  if (yaml.inject?.port?.env && port !== undefined) env[yaml.inject.port.env] = String(port);
  if (yaml.inject?.host?.env) env[yaml.inject.host.env] = host;

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = projectLogDir(projectId);
  const logBase = stamp;
  const logFile = path.join(dir, `${logBase}.log`);
  const metaFile = path.join(dir, `${logBase}.meta.json`);
  const startedAt = new Date().toISOString();

  const child = spawn(command, { cwd: projectDir, env, shell: true, windowsHide: true });
  if (child.pid === undefined) throw new Error('프로세스를 시작하지 못했습니다.');

  const logStream = fs.createWriteStream(logFile, { flags: 'a' });
  // 디스크 오류로 서버 전체가 죽지 않도록 한다. 로그 기록 실패는 실행 자체를 막지 않는다.
  let logStreamBroken = false;
  logStream.on('error', (err) => {
    logStreamBroken = true;
    console.error(`[VibeHub] 로그 파일 기록 실패 (${logFile}): ${err.message}`);
  });
  const writeLog = (text: string) => {
    if (!logStreamBroken) logStream.write(text);
  };
  writeLog(`[VibeHub] ${startedAt} 실행: ${command} (mode=${mode}${port !== undefined ? `, port=${port}` : ''})\n`);

  const urls: string[] = [];
  if (port !== undefined) {
    urls.push(`http://127.0.0.1:${port}`);
    if (mode === 'external') {
      const ip = lanIp();
      if (ip) urls.push(`http://${ip}:${port}`);
    }
  } else if (yaml.service?.url) {
    urls.push(yaml.service.url);
  }

  const proc: Proc = {
    info: { projectId, pid: child.pid, port, mode, host, command, startedAt, urls, logBase },
    child,
    buffer: [],
    listeners: new Set(),
    stopping: false,
  };
  running.set(projectId, proc);
  persistRunning();

  const meta: RunMeta = { file: `${logBase}.log`, command, port, mode, startedAt };
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2), 'utf8');

  const pushLine = (line: string) => {
    proc.buffer.push(line);
    if (proc.buffer.length > LOG_BUFFER_MAX) proc.buffer.shift();
    writeLog(line + '\n');
    for (const fn of proc.listeners) fn('line', line);
  };

  let pending = '';
  const onData = (chunk: Buffer) => {
    pending += chunk.toString('utf8');
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? '';
    for (const line of lines) pushLine(line);
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);

  child.on('error', (err) => {
    pushLine(`[VibeHub] 실행 오류: ${err.message}`);
  });

  // 'exit'은 stdio flush를 기다리지 않아 마지막 출력(주로 실패 원인)이 유실된다.
  // 정상 경로에서는 stdio가 모두 닫히는 'close'에서 마무리하고,
  // 손자 프로세스가 파이프를 붙잡고 있는 경우를 대비해 타이머로 강제 마무리한다.
  let finalized = false;
  const finalize = (code: number | null) => {
    if (finalized) return;
    finalized = true;
    clearTimeout(flushTimer);
    if (pending) {
      pushLine(pending);
      pending = '';
    }
    pushLine(
      proc.stopping
        ? '[VibeHub] 사용자 요청으로 중지되었습니다.'
        : `[VibeHub] 프로세스 종료 (exit code: ${code ?? 'null'})`,
    );
    logStream.end();
    try {
      const m: RunMeta = { ...meta, endedAt: new Date().toISOString(), exitCode: code, stopped: proc.stopping };
      fs.writeFileSync(metaFile, JSON.stringify(m, null, 2), 'utf8');
    } catch {
      // meta 기록 실패는 치명적이지 않음
    }
    for (const fn of proc.listeners) fn('exit', String(code ?? ''));
    running.delete(projectId);
    persistRunning();
    pruneOldRuns(projectId);
  };

  // 'exit'과 'close'의 발생 순서에 의존하지 않도록 양쪽 모두에서 처리한다.
  let flushTimer: NodeJS.Timeout | undefined;
  let exitCode: number | null = null;
  child.on('exit', (code) => {
    exitCode = code;
    flushTimer = setTimeout(() => finalize(code), FLUSH_GRACE_MS);
  });
  child.on('close', () => finalize(exitCode));

  return { ...proc.info };
}

function killTree(pid: number) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // 이미 종료됨
      }
    }
  }
}

/** 프로세스 트리 전체를 종료한다. */
export function stop(projectId: string): boolean {
  const proc = running.get(projectId);
  if (!proc) return false;
  proc.stopping = true;
  killTree(proc.info.pid);
  return true;
}

/** 종료를 막아야 하는 OS 핵심 프로세스 (소문자 비교) */
const PROTECTED_NAMES = new Set([
  'system',
  'system idle process',
  'registry',
  'memory compression',
  'smss.exe',
  'csrss.exe',
  'wininit.exe',
  'winlogon.exe',
  'services.exe',
  'lsass.exe',
  'lsaiso.exe',
  'svchost.exe',
  'fontdrvhost.exe',
  'dwm.exe',
  'spoolsv.exe',
  'explorer.exe',
]);

/** 해당 PID를 VibeHub가 실행 중인 프로젝트가 있으면 그 projectId를 돌려준다. */
export function findManagedByPid(pid: number): string | undefined {
  for (const proc of running.values()) if (proc.info.pid === pid) return proc.info.projectId;
  return undefined;
}

export interface KillPidResult {
  ok: boolean;
  /** 실패 사유 코드 (ok=false일 때) */
  reason?: 'protected' | 'self' | 'not-found';
  message?: string;
  /** VibeHub가 관리 중인 프로젝트를 대신 중지한 경우 */
  stoppedProject?: string;
}

/**
 * 임의의 PID를 트리째 강제 종료한다.
 * OS 핵심 프로세스와 VibeHub 자신은 거부하고, VibeHub가 실행 중인 프로젝트면 정상 stop 경로로 넘긴다.
 */
export function killPid(pid: number, processName?: string): KillPidResult {
  if (!Number.isInteger(pid) || pid <= 4)
    return { ok: false, reason: 'protected', message: '시스템 예약 PID는 종료할 수 없습니다.' };
  if (pid === process.pid || pid === process.ppid)
    return { ok: false, reason: 'self', message: 'VibeHub 자신은 종료할 수 없습니다.' };
  if (processName && PROTECTED_NAMES.has(processName.toLowerCase()))
    return { ok: false, reason: 'protected', message: `OS 핵심 프로세스(${processName})는 종료할 수 없습니다.` };

  const projectId = findManagedByPid(pid);
  if (projectId) {
    stop(projectId);
    return { ok: true, stoppedProject: projectId };
  }
  if (!pidAlive(pid)) return { ok: false, reason: 'not-found', message: '이미 종료된 프로세스입니다.' };
  killTree(pid);
  clearOrphan(pid);
  return { ok: true };
}

export function subscribe(projectId: string, fn: (event: string, data: string) => void): { buffer: string[]; unsubscribe: () => void } | undefined {
  const proc = running.get(projectId);
  if (!proc) return undefined;
  proc.listeners.add(fn);
  return { buffer: [...proc.buffer], unsubscribe: () => proc.listeners.delete(fn) };
}

export function listRuns(projectId: string): RunMeta[] {
  const dir = path.join(LOGS_DIR, projectId);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.meta.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as RunMeta;
      } catch {
        return undefined;
      }
    })
    .filter((m): m is RunMeta => !!m)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

export function readRunLog(projectId: string, file: string): string | undefined {
  if (!/^[\w.-]+\.log$/.test(file)) return undefined;
  const p = path.join(LOGS_DIR, projectId, file);
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return undefined;
  }
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** 이전 세션이 남긴 프로세스(비정상 종료 후 잔존)를 감지한다. */
export function detectOrphans(): OrphanProc[] {
  let saved: { projectId: string; pid: number; port?: number; command: string; startedAt: string }[] = [];
  try {
    saved = JSON.parse(fs.readFileSync(RUNNING_FILE, 'utf8'));
  } catch {
    return [];
  }
  const currentPids = new Set([...running.values()].map((p) => p.info.pid));
  return saved
    .filter((s) => !currentPids.has(s.pid))
    .map((s) => ({ ...s, alive: pidAlive(s.pid) }))
    .filter((s) => s.alive);
}

export function killOrphan(pid: number): boolean {
  const orphans = detectOrphans();
  if (!orphans.some((o) => o.pid === pid)) return false;
  killTree(pid);
  clearOrphan(pid);
  return true;
}

export function clearOrphan(pid: number) {
  try {
    const saved: { pid: number }[] = JSON.parse(fs.readFileSync(RUNNING_FILE, 'utf8'));
    fs.writeFileSync(RUNNING_FILE, JSON.stringify(saved.filter((s) => s.pid !== pid), null, 2), 'utf8');
  } catch {
    // 파일이 없으면 무시
  }
}

let cleanedUp = false;
/** VibeHub 종료 시 실행 중인 개발 서버를 모두 종료해 고아 프로세스를 남기지 않는다. */
export function shutdownAll() {
  if (cleanedUp) return;
  cleanedUp = true;
  for (const proc of running.values()) {
    proc.stopping = true;
    killTree(proc.info.pid);
  }
  running.clear();
  try {
    fs.writeFileSync(RUNNING_FILE, '[]', 'utf8');
  } catch {
    // 무시
  }
}

process.on('exit', shutdownAll);
process.on('SIGINT', () => {
  shutdownAll();
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdownAll();
  process.exit(0);
});
