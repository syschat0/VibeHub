import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { DATA_DIR, PORT } from './config.js';

const TOKEN_FILE = path.join(DATA_DIR, 'session-token.txt');

function loadOrCreateToken(): string {
  try {
    const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (t.length >= 32) return t;
  } catch {
    // 없으면 새로 생성
  }
  const t = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(TOKEN_FILE, t, 'utf8');
  return t;
}

export const sessionToken = loadOrCreateToken();

const allowedHosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const allowedOrigins = new Set([
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
  // Vite 개발 서버
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]);

/**
 * 로컬 API 보호: Host 검증(DNS rebinding 차단) + Origin 검증(CSRF 차단) + 세션 토큰.
 * EventSource는 커스텀 헤더를 지원하지 않으므로 토큰을 쿼리 파라미터로도 허용한다.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const host = req.headers.host || '';
  if (!allowedHosts.has(host)) {
    return res.status(403).json({ error: 'forbidden-host', message: '허용되지 않은 Host 헤더입니다.' });
  }
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: 'forbidden-origin', message: '허용되지 않은 Origin입니다.' });
  }
  // 토큰 발급 엔드포인트는 Host/Origin 검증만 통과하면 허용
  if (req.path === '/session') return next();

  const token = req.headers['x-vibehub-token'] || req.query.token;
  if (token !== sessionToken) {
    return res.status(401).json({ error: 'unauthorized', message: '세션 토큰이 유효하지 않습니다.' });
  }
  next();
}
