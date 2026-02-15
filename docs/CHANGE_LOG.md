# 작업 로그 (Work Log)

프로젝트 수정 작업이 발생할 때마다 아래 형식으로 기록합니다.

---

## 기록 규칙
- 날짜: `YYYY-MM-DD`
- 시간: `HH:mm` (24시간 형식)
- 파일 경로는 상대 경로로 기록
- 한 작업 단위(의도/수정/검증)마다 1개 항목 추가

---

## 로그 템플릿
### [YYYY-MM-DD HH:mm]
- 작업 유형: `추가 | 수정 | 리팩터링 | 문서화 | 버그수정`
- 수정 파일:
  - `path/to/file`
- 변경 요약:
  - 무엇을 왜 바꿨는지 간단히 작성
- 검증:
  - 실행/테스트/수동확인 내역
- 비고:
  - 후속 작업 또는 이슈

---

## 작업 내역
### [2026-02-14 17:30]
- 작업 유형: `문서화`
- 수정 파일:
  - `docs/WORK_LOG.md`
- 변경 요약:
  - 작업로그 파일을 신규 생성하고 기록 규칙/템플릿을 추가함.
- 검증:
  - 문서 파일 생성 및 내용 확인.
- 비고:
  - 이후 코드/문서 수정 시 본 파일에 항목을 누적 기록.

### [2026-02-14 18:20]
- 작업 유형: `추가`
- 수정 파일:
  - `.gitignore`
  - `package.json`
  - `electron.vite.config.ts`
  - `tsconfig.json`
  - `eslint.config.js`
  - `index.html`
  - `electron/main/index.ts`
  - `electron/main/ipc.ts`
  - `electron/main/db.ts`
  - `electron/main/validation.ts`
  - `electron/main/services/ocr.ts`
  - `electron/main/services/links.ts`
  - `electron/main/services/classifier.ts`
  - `electron/preload/index.ts`
  - `shared/types.ts`
  - `src/main.tsx`
  - `src/App.tsx`
  - `src/styles.css`
  - `src/vite-env.d.ts`
  - `.env.example`
  - `README.md`
- 변경 요약:
  - Electron+React+TS+Vite+SQLite 기본 구조를 신규 구성함.
  - OCR 캡처(디스플레이 캡처 -> Tesseract -> IPC -> DB 저장)와 캡처 텍스트 버전 저장을 구현함.
  - 링크 저장/썸네일 메타데이터 추출/수동 카테고리 태깅 기능을 구현함.
  - OpenAI API 기반 자동 카테고리 제안(신뢰도/근거 포함)과 승인/거절 플로우를 구현함.
- 검증:
  - WSL2 환경에서 파일 생성/구조/IPC 경로를 점검함.
  - `node` 미설치로 `lint/typecheck/test`는 아직 실행하지 못함.
- 비고:
  - WSL2에 Node.js 설치 후 `npm install && npm run lint && npm run typecheck && npm run test` 실행 필요.
  - 수동 테스트 시나리오:
    1. OCR 캡처 버튼 클릭 -> 화면 캡처 허용 -> 캡처 목록 생성 및 텍스트 편집/저장 시 버전 추가 확인.
    2. 기사/유튜브 URL 저장 -> 썸네일/메타데이터 표시 확인 -> 카테고리 생성 후 링크 태깅 확인.
    3. 링크/캡처에 자동 분류 실행 -> 제안 신뢰도/근거 표시 확인 -> 승인 시(링크 기준) 카테고리 연결 확인.

### [2026-02-14 18:32]
- 작업 유형: `버그수정`
- 수정 파일:
  - `package.json`
  - `shared/types.ts`
  - `src/vite-env.d.ts`
  - `src/lib/smoke.test.ts`
  - `electron.vite.config.ts`
  - `src/renderer/index.html`
  - `src/renderer/main.tsx`
  - `eslint.config.js`
- 변경 요약:
  - WSL2 개발 환경에서 Node를 `nvm`으로 설치하고 프로젝트 의존성을 설치함.
  - `electron-vite` 호환을 위해 `vite` 버전을 조정하고 엔트리 설정(main/preload/renderer)을 보완함.
  - renderer 엔트리 파일을 `src/renderer/index.html` 구조로 정리해 빌드 오류를 해결함.
  - 전역 `any` 타입을 제거하고 IPC 브릿지 타입을 `InsightApi`로 통합함.
  - `@types/better-sqlite3` 추가 및 smoke test 추가로 타입/테스트 게이트를 안정화함.
  - 빌드 산출물(`out`)이 린트 대상에 들어오지 않도록 ESLint ignore를 보강함.
- 검증:
  - `npm install` 성공 (WSL2, Node v20.20.0)
  - `npm run lint` 통과
  - `npm run typecheck` 통과
  - `npm run test` 통과 (1 passed)
  - `npm run build` 통과
- 비고:
  - 기본 Node는 `nvm`의 `20`으로 설정됨.

### [2026-02-14 18:41]
- 작업 유형: `버그수정`
- 수정 파일:
  - `electron.vite.config.ts`
  - `electron/main/index.ts`
- 변경 요약:
  - `better-sqlite3`를 main 번들에서 external 처리해 `commonjsRequire` 관련 런타임 오류를 완화함.
  - Electron 하드웨어 가속 비활성화(`app.disableHardwareAcceleration()`)를 적용해 WSL 그래픽 드라이버 이슈 영향을 줄임.
  - 프로덕션 로딩 경로를 `out/renderer/index.html`로 맞춤.
- 검증:
  - `npm run typecheck` 통과.
  - `npm run build` 통과.
  - `dist/main/index.js`에서 `import Database from \"better-sqlite3\"` 형태로 external 적용 확인.
- 비고:
  - WSL 환경에서는 `npm run dev`가 장기 프로세스라 터미널 세션 타임아웃에 주의.
