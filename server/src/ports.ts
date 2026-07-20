import net from 'node:net';
import { exec } from 'node:child_process';
import type { Listener } from './types.js';

/** 지정 호스트에 바인딩을 시도해 포트가 비어 있는지 확인한다. */
export function isPortFree(port: number, host = '0.0.0.0'): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.listen(port, host, () => srv.close(() => resolve(true)));
  });
}

export async function findFreePort(from: number): Promise<number | undefined> {
  for (let p = from; p < from + 200 && p <= 65535; p++) {
    if (await isPortFree(p)) return p;
  }
  return undefined;
}

function run(cmd: string): Promise<string> {
  return new Promise((resolve) => {
    exec(cmd, { timeout: 8000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      resolve(err ? '' : stdout);
    });
  });
}

/** 현재 LISTENING 상태인 TCP 포트 목록과 점유 프로세스 정보를 얻는다. (Windows) */
export async function listListeners(): Promise<Listener[]> {
  const out = await run('netstat -ano -p TCP');
  const items: Listener[] = [];
  for (const line of out.split(/\r?\n/)) {
    if (!/LISTENING/i.test(line)) continue;
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) continue;
    const local = parts[1];
    const pid = Number(parts[4]);
    const idx = local.lastIndexOf(':');
    if (idx < 0 || !Number.isFinite(pid)) continue;
    items.push({ address: local.slice(0, idx), port: Number(local.slice(idx + 1)), pid });
  }
  const pids = [...new Set(items.map((i) => i.pid))];
  const names = await pidNames(pids);
  for (const it of items) it.processName = names.get(it.pid);
  return items;
}

async function pidNames(pids: number[]): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  if (!pids.length) return map;
  const out = await run('tasklist /FO CSV /NH');
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)","(\d+)"/);
    if (m) {
      const pid = Number(m[2]);
      if (pids.includes(pid)) map.set(pid, m[1]);
    }
  }
  return map;
}

export async function findOccupant(port: number): Promise<Listener | undefined> {
  const listeners = await listListeners();
  return listeners.find((l) => l.port === port);
}
