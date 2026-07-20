import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { sessionToken } from './auth.js';
import { listEntries, getEntry, addEntry, removeEntry } from './registry.js';
import { assembleAll, assembleProject } from './assemble.js';
import { inferProject } from './infer.js';
import { writeYamlDraft, saveYamlRaw, yamlPath, loadYaml } from './projectYaml.js';
import * as procman from './procman.js';
import { setLastRun, clearLastRun, getLastRun } from './lastRun.js';
import { isPortFree, findFreePort, findOccupant, listListeners } from './ports.js';
import { openFolder, openEditor, openTerminal, openBrowser, pickFolder, isPickerOpen } from './openers.js';
import { COMMON_GUIDELINES } from './guidelines.js';
import { PORT } from './config.js';
import type { RunMode } from './types.js';

export const api = Router();

function fail(status: number, error: string, message: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error(message), { status, error, extra });
}

const wrap =
  (fn: (req: any, res: any) => Promise<void> | void) =>
  async (req: any, res: any) => {
    try {
      await fn(req, res);
    } catch (e) {
      const err = e as Error & { status?: number; error?: string; extra?: Record<string, unknown>; code?: string };
      res.status(err.status ?? 500).json({
        error: err.error ?? err.code ?? 'internal',
        message: err.message,
        ...(err.extra ?? {}),
      });
    }
  };

// ---------- 세션 ----------
api.post('/session', (_req, res) => {
  res.json({ token: sessionToken });
});

// ---------- 프로젝트 목록/등록 ----------
api.get('/projects', wrap(async (_req, res) => {
  res.json({ projects: await assembleAll() });
}));

api.post('/projects', wrap(async (req, res) => {
  const p = String(req.body?.path ?? '').trim();
  if (!p) throw fail(400, 'bad-request', '프로젝트 경로를 입력하세요.');
  const abs = path.resolve(p);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory())
    throw fail(400, 'not-found', `폴더를 찾을 수 없습니다: ${abs}`);

  const entry = addEntry(abs);
  // project.yaml이 없으면 기존 파일 분석으로 초안 생성.
  // 초안 생성이 실패하면 등록만 남지 않도록 되돌린다.
  try {
    if (!fs.existsSync(yamlPath(abs))) {
      writeYamlDraft(abs, inferProject(abs));
    }
  } catch (e) {
    removeEntry(entry.id);
    throw fail(500, 'draft-failed', `project.yaml 초안을 생성하지 못했습니다: ${(e as Error).message}`);
  }
  res.status(201).json({ project: await assembleProject(entry) });
}));

api.delete('/projects/:id', wrap(async (req, res) => {
  if (procman.isRunning(req.params.id)) throw fail(409, 'running', '실행 중인 프로젝트는 먼저 중지하세요.');
  if (!removeEntry(req.params.id)) throw fail(404, 'not-found', '등록되지 않은 프로젝트입니다.');
  clearLastRun(req.params.id);
  res.json({ ok: true });
}));

function requireEntry(id: string) {
  const entry = getEntry(id);
  if (!entry) throw fail(404, 'not-found', '등록되지 않은 프로젝트입니다.');
  return entry;
}

api.get('/projects/:id', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  const project = await assembleProject(entry);
  const { raw } = fs.existsSync(entry.path) ? loadYaml(entry.path) : { raw: undefined };
  res.json({ project, yamlRaw: raw });
}));

// ---------- project.yaml 편집 ----------
api.put('/projects/:id/yaml', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  if (!fs.existsSync(entry.path)) throw fail(409, 'disconnected', '프로젝트 경로가 존재하지 않습니다.');
  const content = String(req.body?.content ?? '');
  const result = saveYamlRaw(entry.path, content);
  if (result.error) throw fail(400, 'invalid-yaml', result.error);
  res.json({ project: await assembleProject(entry) });
}));

// project.yaml을 자동 추론으로 다시 생성 (기존 파일은 덮어쓴다)
api.post('/projects/:id/yaml/regenerate', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  if (!fs.existsSync(entry.path)) throw fail(409, 'disconnected', '프로젝트 경로가 존재하지 않습니다.');
  writeYamlDraft(entry.path, inferProject(entry.path));
  const { raw } = loadYaml(entry.path);
  res.json({ project: await assembleProject(entry), yamlRaw: raw });
}));

// ---------- 문서 읽기 (프로젝트 폴더 내부로 제한) ----------
const READABLE_EXT = new Set(['.md', '.txt', '.yaml', '.yml', '.json']);
api.get('/projects/:id/file', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  const name = String(req.query.name ?? '');
  const resolved = path.resolve(entry.path, name);
  const rel = path.relative(path.resolve(entry.path), resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel))
    throw fail(403, 'forbidden-path', '프로젝트 폴더 밖의 파일은 읽을 수 없습니다.');
  if (!READABLE_EXT.has(path.extname(resolved).toLowerCase()))
    throw fail(403, 'forbidden-ext', '허용되지 않은 파일 형식입니다.');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile())
    throw fail(404, 'not-found', '파일이 없습니다.');
  // symlink가 프로젝트 폴더 밖을 가리키는 경우를 차단한다 (경로 문자열 검사만으로는 통과하므로).
  const realRoot = fs.realpathSync(path.resolve(entry.path));
  const realFile = fs.realpathSync(resolved);
  const realRel = path.relative(realRoot, realFile);
  if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel))
    throw fail(403, 'forbidden-path', '프로젝트 폴더 밖의 파일은 읽을 수 없습니다.');
  res.json({ name, content: fs.readFileSync(realFile, 'utf8') });
}));

// ---------- 실행 / 중지 ----------
api.post('/projects/:id/start', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  if (!fs.existsSync(entry.path)) throw fail(409, 'disconnected', '프로젝트 경로가 존재하지 않습니다.');
  if (procman.isRunning(entry.id)) throw fail(409, 'already-running', '이미 실행 중입니다.');

  const { yaml, error } = loadYaml(entry.path);
  if (!yaml) throw fail(400, 'invalid-yaml', error ?? 'project.yaml을 읽을 수 없습니다.');
  if (!yaml.commands?.dev) throw fail(400, 'no-dev-command', 'project.yaml에 commands.dev가 없습니다.');

  const mode: RunMode = req.body?.mode === 'external' ? 'external' : req.body?.mode === 'local' ? 'local' : (yaml.defaultMode ?? 'local');
  if (mode === 'external' && !procman.hostInjectable(yaml))
    throw fail(400, 'host-not-injectable', '호스트를 주입할 수 없는 프로젝트라 외부 모드로 실행할 수 없습니다.');

  const requestedPort: number | undefined = typeof req.body?.port === 'number' ? req.body.port : undefined;
  const declaredPort = yaml.service?.port;
  const injectable = procman.portInjectable(yaml);
  if (requestedPort !== undefined && requestedPort !== declaredPort && !injectable)
    throw fail(400, 'port-not-injectable', '포트를 주입할 수 없는 프로젝트라 다른 포트로 실행할 수 없습니다.');

  const port = requestedPort ?? declaredPort;
  if (port !== undefined) {
    const free = await isPortFree(port);
    if (!free) {
      const occupant = await findOccupant(port);
      if (injectable) {
        const suggestedPort = await findFreePort(port + 1);
        throw fail(409, 'port-busy', `포트 ${port}이(가) 이미 사용 중입니다.`, { occupant, suggestedPort, injectable: true });
      }
      throw fail(409, 'port-busy-fixed', `포트 ${port}이(가) 이미 사용 중이며, 이 프로젝트는 포트를 변경할 수 없습니다.`, {
        occupant,
        injectable: false,
      });
    }
  }

  const run = procman.start(entry.id, entry.path, yaml, { mode, port });
  setLastRun(entry.id, { mode, port, url: run.urls[0], startedAt: run.startedAt });
  res.json({ run });
}));

api.post('/projects/:id/stop', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  if (!procman.stop(entry.id)) throw fail(409, 'not-running', '실행 중이 아닙니다.');
  res.json({ ok: true });
}));

// ---------- 로그 ----------
api.get('/projects/:id/runs', wrap(async (req, res) => {
  requireEntry(req.params.id);
  res.json({ runs: procman.listRuns(req.params.id) });
}));

api.get('/projects/:id/runs/:file', wrap(async (req, res) => {
  requireEntry(req.params.id);
  const content = procman.readRunLog(req.params.id, req.params.file);
  if (content === undefined) throw fail(404, 'not-found', '로그 파일이 없습니다.');
  res.json({ content });
}));

api.get('/projects/:id/logs/stream', (req, res) => {
  const entry = getEntry(req.params.id);
  if (!entry) return res.status(404).end();
  const sub = procman.subscribe(entry.id, (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  });
  if (!sub) return res.status(409).json({ error: 'not-running', message: '실행 중이 아닙니다.' });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  for (const line of sub.buffer) res.write(`event: line\ndata: ${JSON.stringify(line)}\n\n`);

  const keepAlive = setInterval(() => res.write(': keep-alive\n\n'), 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sub.unsubscribe();
  });
});

// ---------- 폴더 / 에디터 / 터미널 / 브라우저 열기 ----------
api.post('/projects/:id/open', wrap(async (req, res) => {
  const entry = requireEntry(req.params.id);
  if (!fs.existsSync(entry.path)) throw fail(409, 'disconnected', '프로젝트 경로가 존재하지 않습니다.');
  const target = String(req.body?.target ?? '');
  if (target === 'folder') openFolder(entry.path);
  else if (target === 'editor') openEditor(entry.path);
  else if (target === 'terminal') openTerminal(entry.path);
  else if (target === 'browser') {
    const run = procman.isRunning(entry.id);
    const { yaml } = loadYaml(entry.path);
    const url =
      run?.urls[0] ??
      getLastRun(entry.id)?.url ??
      yaml?.service?.url ??
      (yaml?.service?.port ? `http://127.0.0.1:${yaml.service.port}` : undefined);
    if (!url) throw fail(400, 'no-url', '열 수 있는 서비스 URL이 없습니다.');
    openBrowser(url);
  } else throw fail(400, 'bad-request', '알 수 없는 대상입니다.');
  res.json({ ok: true });
}));

// ---------- 폴더 선택 대화상자 ----------
api.post('/system/pick-folder', wrap(async (_req, res) => {
  if (process.platform !== 'win32')
    throw fail(501, 'unsupported', '폴더 선택 대화상자는 현재 Windows에서만 지원됩니다. 경로를 직접 입력하세요.');
  if (isPickerOpen()) throw fail(409, 'picker-open', '이미 폴더 선택 창이 열려 있습니다.');
  const folder = await pickFolder();
  res.json({ path: folder ?? null });
}));

// ---------- 포트 현황 ----------
api.get('/ports', wrap(async (_req, res) => {
  const [projects, listeners] = await Promise.all([assembleAll(), listListeners()]);
  const rows = projects.map((p) => {
    const declaredPort = p.yaml?.service?.port;
    const run = p.run;
    const activePort = run?.port ?? declaredPort;
    const listener = activePort !== undefined ? listeners.find((l) => l.port === activePort) : undefined;
    const occupiedByOther = !!listener && !run;
    return {
      id: p.id,
      name: p.name,
      declaredPort,
      runningPort: run?.port,
      mode: run?.mode,
      running: !!run,
      urls: run?.urls ?? [],
      portInjectable: p.portInjectable,
      hostInjectable: p.hostInjectable,
      occupant: occupiedByOther ? listener : undefined,
    };
  });
  // 프로젝트 간 선언 포트 충돌
  const counts = new Map<number, number>();
  for (const r of rows) if (r.declaredPort !== undefined) counts.set(r.declaredPort, (counts.get(r.declaredPort) ?? 0) + 1);
  const conflicts = [...counts.entries()].filter(([, n]) => n > 1).map(([port]) => port);
  // VibeHub가 직접 실행 중인 프로세스는 그리드에서 구분해 표시한다
  const managedPids = projects.filter((p) => p.run).map((p) => ({ pid: p.run!.pid, name: p.name }));
  res.json({ rows, listeners, conflicts, managedPids, lanIp: procman.lanIp() });
}));

// ---------- 공통 지침 ----------
api.get('/guidelines', (_req, res) => {
  res.json({ content: COMMON_GUIDELINES });
});

// ---------- 시스템 (고아 프로세스 등) ----------
api.get('/system', wrap(async (_req, res) => {
  res.json({
    version: '0.1.0',
    port: PORT,
    lanIp: procman.lanIp(),
    orphans: procman.detectOrphans(),
    projectCount: listEntries().length,
  });
}));

api.post('/system/orphans/:pid/kill', wrap(async (req, res) => {
  const pid = Number(req.params.pid);
  if (!procman.killOrphan(pid)) throw fail(404, 'not-found', '해당 고아 프로세스를 찾을 수 없습니다.');
  res.json({ ok: true });
}));

/** LISTENING 포트 그리드에서 점유 프로세스를 강제 종료한다. */
api.post('/system/pids/:pid/kill', wrap(async (req, res) => {
  const pid = Number(req.params.pid);
  if (!Number.isInteger(pid)) throw fail(400, 'bad-request', 'PID가 올바르지 않습니다.');

  // 실제로 포트를 점유 중인 프로세스만 대상으로 삼는다 (임의 PID 종료 방지)
  const listeners = await listListeners();
  const listener = listeners.find((l) => l.pid === pid);
  if (!listener) throw fail(404, 'not-found', '해당 PID가 더 이상 포트를 점유하고 있지 않습니다.');

  const result = procman.killPid(pid, listener.processName);
  if (!result.ok) throw fail(result.reason === 'not-found' ? 404 : 403, result.reason ?? 'failed', result.message ?? '종료하지 못했습니다.');
  res.json({ ok: true, stoppedProject: result.stoppedProject });
}));

api.post('/system/orphans/:pid/dismiss', wrap(async (req, res) => {
  procman.clearOrphan(Number(req.params.pid));
  res.json({ ok: true });
}));
