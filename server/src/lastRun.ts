import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import type { LastRun } from './types.js';

const LAST_RUN_FILE = path.join(DATA_DIR, 'lastRun.json');

type LastRunMap = Record<string, LastRun>;

function load(): LastRunMap {
  try {
    return JSON.parse(fs.readFileSync(LAST_RUN_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function save(map: LastRunMap) {
  fs.writeFileSync(LAST_RUN_FILE, JSON.stringify(map, null, 2), 'utf8');
}

export function getLastRun(projectId: string): LastRun | undefined {
  return load()[projectId];
}

export function setLastRun(projectId: string, lastRun: LastRun) {
  const map = load();
  map[projectId] = lastRun;
  save(map);
}

export function clearLastRun(projectId: string) {
  const map = load();
  if (projectId in map) {
    delete map[projectId];
    save(map);
  }
}
