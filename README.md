# VibeHub

여러 개의 로컬 개발 프로젝트를 한곳에서 확인하고 실행하는 프로젝트 관리 도구입니다.

프로젝트 선택 → 실행 → 브라우저/에디터 열기 → 로그 확인 → 현재 작업과 AI 규칙 확인을 하나의 UI에서 처리합니다. 자세한 배경과 기능 정의는 [PRD.md](PRD.md)를 참고하세요.

## 요구 사항

- Windows (프로세스 트리 종료, 포트 감지가 Windows 기준으로 구현됨)
- Node.js 20 이상

## 시작하기

```bash
npm install
npm run build   # 클라이언트 빌드 + 서버 타입 검사
npm start       # http://127.0.0.1:5720
```

개발 모드 (서버 + Vite 개발 서버 동시 실행, UI는 http://localhost:5173):

```bash
npm run dev
```

포트 변경: 환경변수 `VIBEHUB_PORT` (기본 5720)

## 사용 방법

1. 대시보드에서 프로젝트 폴더 경로를 입력해 등록합니다.
   - `package.json`, `pyproject.toml` 등을 분석해 기술 스택과 실행 명령을 추론하고 `project.yaml` 초안을 자동 생성합니다. (기존 `project.yaml`이 있으면 그대로 사용)
2. ▶ 실행 버튼으로 개발 서버를 시작합니다. 실행 모드(로컬/외부)와 포트를 선택할 수 있습니다.
   - 포트가 이미 점유된 경우 점유 프로세스를 표시하고, 포트 주입이 가능한 프로젝트는 빈 포트를 제안합니다.
3. 로그 탭에서 실시간 출력을 확인합니다. 프로젝트당 최근 10회 실행 로그가 보관됩니다.
4. 포트 현황 화면에서 프로젝트별 선언·점유 포트와 충돌, 외부 공개 여부를 확인합니다.

## project.yaml 규격

```yaml
name: my-project
description: 설명
stack: [node, vite, react]
commands:
  dev: npm run dev -- --port {port} --host {host}   # {port}/{host}는 실행 시 치환
  build: npm run build
  test: npm test
service:
  port: 5173
  url: http://127.0.0.1:5173
inject:            # 환경변수로 주입받는 경우 선언
  port: { env: PORT }
  host: { env: HOST }
defaultMode: local  # local | external
docs: [README.md, TASK.md, AGENTS.md]
```

포트/호스트 주입 방식은 두 가지입니다.

- **명령 인자 템플릿**: `commands.dev`에 `{port}`, `{host}` 자리표시자를 넣으면 실행 시 치환됩니다.
- **환경변수**: `inject.port.env` / `inject.host.env`에 변수명을 선언하면 실행 시 주입됩니다.

둘 다 없는 프로젝트는 고정 포트로 취급되어 포트 자동 할당과 외부 모드 전환이 비활성화됩니다.

## 구조

- `server/` — Express + TypeScript 로컬 API 서버 (127.0.0.1 전용 바인딩, 세션 토큰 + Origin/Host 검증)
- `client/` — React + Vite UI (빌드 결과물을 서버가 정적 서빙)
- `data/` — 등록 목록(registry.json), 실행 로그, 세션 토큰 (커밋 대상 아님)

## 보안

- API 서버는 `127.0.0.1`에만 바인딩됩니다.
- 모든 API 요청은 세션 토큰(`X-VibeHub-Token`)과 Host/Origin 헤더 검증을 거칩니다. (CSRF, DNS rebinding 차단)
- 등록된 프로젝트의 선언된 명령만 실행하며, UI에서 임의 명령을 실행할 수 없습니다.
- 파일 읽기는 프로젝트 폴더 내부의 문서 파일(.md, .txt, .yaml, .json)로 제한됩니다.
