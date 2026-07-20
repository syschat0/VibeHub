import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** 저장소(repo) 루트 */
export const ROOT = path.resolve(__dirname, '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const LOGS_DIR = path.join(DATA_DIR, 'logs');
export const CLIENT_DIST = path.join(ROOT, 'client', 'dist');

export const PORT = Number(process.env.VIBEHUB_PORT || 5720);
export const BIND_HOST = '127.0.0.1';

/** 프로젝트당 보관하는 최근 실행 로그 수 */
export const MAX_RUNS_PER_PROJECT = 10;

for (const d of [DATA_DIR, LOGS_DIR]) fs.mkdirSync(d, { recursive: true });
