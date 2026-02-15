# Default Working Agreement

## 1) 기본 규칙

### Language
- 사용자가 한국어로 요청하면, 응답과 확인 문구는 간결한 한국어로 작성한다.

### Execution policy
- 일반적인 read/edit/run 작업은 확인 없이 진행한다.
- 아래 작업은 반드시 사전 확인 후 실행한다.
1. `git commit`
2. `git push`
3. 파일/디렉터리 삭제 (`rm`, `del`, `Remove-Item`, 재귀 삭제 포함)
4. 파괴적 히스토리/체크아웃 (`git reset --hard`, `git checkout --`, force-clean)

### Development environment (WSL-first)
- 기본 개발 환경은 WSL2로 사용한다.
- 의존성 설치, 코드 생성, lint/typecheck/test, 빌드 등 개발 도구 실행은 WSL에서 수행한다.
- Windows는 앱 실행/수동 검증/패키징 확인 용도로 사용한다.
- 동일 작업에 대해 WSL 명령을 우선 제시하고, Windows 명령은 실행 단계에서만 보조적으로 사용한다.

### Plan-first workflow
- 모든 요청에 대해 실행 전 짧은 계획(3~5줄)을 먼저 제시한다.
- 사용자가 계획 수정을 요청하면, 계획을 먼저 갱신한 뒤 실행한다.
- 크리티컬 액션이 없으면 승인 대기 없이 실행한다.

### Coding & safety
- 기존 코드 스타일과 구조를 우선 존중한다.
- 요구사항 범위를 넘는 대규모 리팩터링은 피한다.
- 복잡한 로직에는 짧고 실질적인 주석만 추가한다.
- 사용자 요청이 없는 한 파괴적 git 명령은 사용하지 않는다.

### Quality gate
- 배포/머지 전 아래 항목을 통과해야 한다.
1. `lint`
2. `typecheck`
3. `test`
- 기능 완료 기준(DoD): 핵심 수동 테스트 시나리오 최소 3개 기록.

### Security
- OpenAI API 키는 `.env`로만 관리한다.
- 키/토큰/민감정보를 코드, 로그, 커밋에 남기지 않는다.
- 외부 전송 시 최소 데이터 원칙을 적용한다(제목/요약 우선, 원문 전체 전송 지양).

### Skills
- 요청이 스킬 설명과 일치하면 해당 스킬을 우선 사용한다.
- 스킬 설치/조회가 필요하면 `skill-installer`를 먼저 사용한다.
- 스킬 적용이 불가하면 이유를 짧게 밝히고 대체 경로로 진행한다.

---

## 2) InsightClip 프로젝트 규칙

### Product scope (우선순위)
1. 스크린샷 OCR (Tesseract 기반)
2. 편집 가능한 텍스트 캔버스(출력 + 사용자 수정)
3. 링크/북마크 저장(기사/유튜브) + 썸네일 + 카테고리
4. OpenAI API 기반 자동 카테고리 생성/분류

### Stack lock
1. `Electron`
2. `React`
3. `TypeScript`
4. `Vite`
5. `SQLite`

### Data & architecture
- Local-first 원칙: OCR 텍스트/스크랩/카테고리는 로컬 DB 우선 저장.
- 권장 테이블: `captures`, `links`, `categories`, `link_categories`.
- 자동 분류 결과는 신뢰도/근거를 함께 저장한다.
- 신뢰도가 낮은 자동 분류는 사용자 확인 후 반영한다.
