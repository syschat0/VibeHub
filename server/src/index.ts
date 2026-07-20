import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { PORT, BIND_HOST, CLIENT_DIST } from './config.js';
import { authMiddleware } from './auth.js';
import { api } from './routes.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// 모든 API는 Host/Origin/토큰 검증을 거친다.
app.use('/api', authMiddleware, api);

// 빌드된 클라이언트 정적 서빙 (개발 중에는 Vite 개발 서버 사용)
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

// 로컬 API는 127.0.0.1에만 바인딩한다. (보안 원칙)
app.listen(PORT, BIND_HOST, () => {
  console.log(`VibeHub 서버 실행 중: http://127.0.0.1:${PORT}`);
  if (!fs.existsSync(CLIENT_DIST)) {
    console.log('클라이언트 빌드가 없습니다. 개발 모드에서는 http://localhost:5173 을 사용하세요.');
  }
});
