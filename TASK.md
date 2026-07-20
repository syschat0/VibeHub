# TASK

## 현재 작업

- MVP 구현 완료 (2026-07-17)
  - 프로젝트 등록 + project.yaml 자동 추론 생성
  - 실행/중지 (프로세스 트리 종료, 포트 충돌 감지·제안, 포트/호스트 주입, 로컬/외부 모드)
  - 포트 현황 뷰 (선언·점유 포트, 충돌, 외부 프로세스 점유 표시)
  - 폴더/에디터/터미널/브라우저 열기
  - 실시간 로그(SSE) + 프로젝트당 최근 10회 실행 로그 보관
  - 문서 보기(README/AGENTS/TASK), project.yaml 편집
  - 호환 규격 검사 체크리스트
  - 상태 동기화 (폴링, 경로 끊김 감지), 고아 프로세스 감지·정리
  - 공통 개발지침 템플릿 (읽기 전용)
  - 보안: 127.0.0.1 바인딩, 세션 토큰 + Host/Origin 검증
- 프로젝트 등록 시 네이티브 폴더 선택 대화상자 추가 (2026-07-17)
  - `POST /api/system/pick-folder` — 서버가 PowerShell(FolderBrowserDialog, STA, EncodedCommand)로 대화상자를 띄우고 선택 경로 반환 (Windows 전용, 그 외 501)
  - 대시보드 등록 폼에 [📂 폴더 선택] 버튼, 선택 경로가 입력칸에 채워짐 (직접 입력도 유지)
- 테마 시스템 추가 (2026-07-17)
  - CSS 변수 기반: `styles.css`는 구조만, 색·폰트·모서리는 `client/src/themes/*.css`의 `[data-theme]` 변수로 정의
  - 새 테마 추가 = 테마 CSS 파일 1개 + `themes/index.ts`의 `THEMES` 항목 1개
  - 기본(다크)/심슨(카툰 스티커)/뉴스페이퍼/핀테크(토스풍 라이트) 테마, 사이드바에서 선택, localStorage 저장

- 파이썬 프로젝트 추론 개선 (2026-07-17)
  - FastAPI 진입 모듈 탐지: `main.py`/`app/main.py`/`src/main.py`/`app.py` 순으로 확인 (기존엔 `main:app` 고정 → DocuGen 실행 실패 원인)
  - `.venv`/`venv`가 있으면 전역 대신 가상환경 python으로 실행 (django/flask/fastapi 공통)

- 공통 개발지침 슬림화 (2026-07-17)
  - 코딩 컨벤션·커밋 메시지·선호 스택·폴더 구조 등 프로젝트별 독립 영역 제거
  - VibeHub 호환 규칙 + AGENTS.md 관리 블록 규칙만 유지

- 로그 탭 개선 (2026-07-17)
  - 선택한 실행의 정보 패널 추가: 실행 커맨드(치환 완료된 실제 명령)·모드·포트·시작/종료 시각·exit code 배지(비정상 종료는 빨간색)
  - 실행 중이 아니면 빈 '실시간' 화면 대신 가장 최근 실행 로그를 자동 표시 (즉시 실패한 실행도 바로 보임)

- 포트 그리드 프로세스 강제 종료 (2026-07-20)
  - `POST /api/system/pids/:pid/kill` — 현재 LISTENING 중인 PID만 대상, 트리째 종료
  - 안전장치: PID ≤ 4, OS 핵심 프로세스(lsass/svchost/csrss/explorer 등), VibeHub 자신·부모 프로세스는 거부
  - VibeHub가 실행 중인 프로젝트의 PID면 taskkill 대신 정상 `stop()` 경로로 처리 (상태·로그 정합성 유지)
  - 시스템 LISTENING 그리드에 [⛔ 종료] 버튼 + 확인 대화상자, VibeHub 관리 프로세스는 칩으로 표시

- 구조 점검 후속 수정 (2026-07-21)
  - `assembleAll`이 선언 포트 맵을 재사용하지 않아 프로젝트 N개당 project.yaml을 N²회 읽던 문제 수정 (`assemble.ts`)
  - 실행 로그 스트림에 `error` 핸들러 추가 — 디스크 오류 시 서버 전체가 죽던 문제 수정 (`procman.ts`)
  - 프로세스 종료 처리를 `exit` 단독에서 `exit`+`close`(+2초 flush 타임아웃)로 변경 — 즉시 실패하는 실행의 마지막 stderr 줄이 유실되던 문제 수정
  - 미사용 상태였던 `Proc.stopping` 연결 — 사용자가 중지한 실행을 `RunMeta.stopped`로 기록하고, UI에서 빨간 `exit 1` 대신 `중지됨`으로 표시
  - 중복 프로젝트 등록이 500으로 나가던 것을 409로 수정, project.yaml 초안 생성 실패 시 등록 롤백 추가
  - 문서 읽기 API에 `realpath` 검사 추가 — symlink/junction으로 프로젝트 폴더 밖 파일을 읽을 수 있던 문제 차단
  - `usePolling`에 중복 요청 가드 추가 — 응답이 폴링 주기보다 느릴 때 요청이 쌓이던 문제 수정

## 남은 문제

- `openers.ts`의 에디터 명령이 `code`로 고정 — 설정에서 변경 가능하게 (PRD 4.2)
- 외부 모드 실행 중 프로젝트의 하드코딩 바인딩 감지 미구현 (감지 가능한 경우 표시, PRD 4.2)
- 의존성 파일 변화 감지 → 재추론 제안 미구현 (PRD 4.7)
- 스크린샷 등록·조회 미구현 (PRD 4.3)
- macOS/Linux 미검증 (프로세스 트리 종료, netstat 파싱이 Windows 전용)

## 다음 작업 (후속 버전)

- AGENTS.md/TASK.md 생성·편집, 공통 지침 편집과 관리 블록 병합·배포
- 규격 누락 항목 원클릭 수정 (예: TASK.md 생성)
- 실시간 파일 감시(watcher) 기반 자동 갱신
- 실행 이력 조회 확대 시 SQLite 도입
- 데스크톱 앱(Tauri) 전환 + 네이티브 폴더 선택
