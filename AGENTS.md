# AGENTS.md — VibeHub 작업 규칙

## 프로젝트 개요

- 목적: 여러 로컬 개발 프로젝트를 한곳에서 확인·실행하는 관리 도구. 요구사항은 PRD.md가 기준.
- 구성: npm workspaces — `server/`(Express + TypeScript, tsx 실행), `client/`(React + Vite + TypeScript)
- 진실의 원천: 관리 대상 프로젝트 정보는 항상 프로젝트 폴더의 파일(project.yaml 등)이 우선. VibeHub 내부 저장소(`data/`)에는 등록 목록·로그 등 자체 데이터만 둔다.

## 규칙

- 서버 API는 반드시 `127.0.0.1`에만 바인딩한다. 인증 미들웨어(Host/Origin/토큰 검증)를 우회하는 라우트를 추가하지 않는다.
- 프로세스 실행은 등록된 프로젝트의 `project.yaml`에 선언된 명령만 허용한다. 임의 명령 실행 API를 만들지 않는다.
- 파일 읽기 API는 프로젝트 폴더 내부 + 허용 확장자(.md, .txt, .yaml, .json)로 제한을 유지한다.
- 프로세스 중지는 트리 전체 종료(taskkill /T)를 유지한다. 고아 프로세스를 남기는 코드 경로를 만들지 않는다.
- 타입 검사: 변경 후 `npm run build`(client 빌드 + server tsc)가 통과해야 한다.
- UI 문구는 한국어로 작성한다.
- 작업 완료 시 TASK.md의 현재 작업/다음 작업을 갱신한다.
