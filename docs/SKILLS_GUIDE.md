# InsightClip 스킬 가이드

## 빠른 시작 (이 스킬 사용법)
1. 프롬프트 첫 줄에 스킬 이름을 먼저 적습니다: `windows-electron-react-ts-vite-sqlite`
2. 구현할 기능 하나를 명확히 지정합니다(OCR, 캔버스, 링크, 자동 분류).
3. 레이어 순서대로 구현을 요청합니다(`main` -> `preload` -> `renderer` -> `db`).
4. 마지막에 품질 게이트 실행을 요청합니다: `lint, typecheck, test 실행`.

## 활성 스킬
1. `windows-electron-react-ts-vite-sqlite`

## 스킬 요약
- 목적: Electron + React + TypeScript + Vite + SQLite 기반 Windows 앱 개발을 일관된 방식으로 진행하기 위한 기준을 제공합니다.
- 위치: `.codex/skills/windows-electron-react-ts-vite-sqlite/SKILL.md`

## 예시 프롬프트
- `windows-electron-react-ts-vite-sqlite 스킬로 main/preload/renderer 구조를 만들고 SQLite 링크 저장 기능을 추가해줘.`
- `windows-electron-react-ts-vite-sqlite 스킬 기준으로 IPC 타입 계약부터 정의하고 DB 흐름까지 구현해줘.`

## 사용 규칙
- 이 프로젝트는 `windows-electron-react-ts-vite-sqlite` 단일 스킬을 기본으로 사용합니다.
- 프롬프트에 스킬 이름이 포함되면 해당 스킬 워크플로를 우선 적용합니다.
- 사용자 요청 없이 대규모 리팩터링은 진행하지 않습니다.

## 표준 워크플로
1. 기능 범위와 대상 레이어(`main`, `preload`, `renderer`, `db`)를 확정합니다.
2. IPC 요청/응답 타입 계약을 먼저 정의합니다.
3. Electron 메인 프로세스에서 SQLite 스키마/쿼리를 구현합니다.
4. preload에서 최소 권한 브리지 API만 노출합니다.
5. renderer에서 UI와 상태(로딩/오류)를 연결합니다.
6. `lint`, `typecheck`, `test`를 실행합니다.

## 완료 기준 (Definition of Done)
1. Windows 런타임에서 기능이 정상 동작합니다.
2. IPC 경계가 타입 안전하며 최소 권한 원칙을 지킵니다.
3. DB 읽기/쓰기 동작이 검증됩니다.
4. `lint`, `typecheck`, `test`를 통과합니다.
5. 핵심 수동 테스트 시나리오를 3개 이상 기록합니다.

## 시나리오: InsightClip 핵심 기능 + 자동 분류
`windows-electron-react-ts-vite-sqlite`스킬을 사용해주세요.
목표: 이미지에서 텍스트를 추출하고, 인터랙티브 캔버스에서 편집하며, 링크를 썸네일/카테고리와 함께 저장하고, OpenAI API로 자동 분류까지 수행하는 Windows 데스크톱 앱을 구현합니다.

1. OCR 캡처 기능
- 참고 레퍼런스: screenshot-OCR (`https://github.com/vik-ma/screenshot-OCR?utm_source=chatgpt.com`)
- 데스크톱 캡처 -> Tesseract 전달 -> IPC로 추출 텍스트 반환 흐름을 구현합니다.
- OCR 결과를 이미지 메타데이터와 함께 `captures` 테이블에 저장합니다.

2. 인터랙티브 텍스트 캔버스 기능
- renderer에 OCR 결과를 표시하는 캔버스형 편집 영역을 만듭니다.
- 사용자 수정, 선택, 저장 동작을 지원합니다.
- 원문/수정본을 버전 형태로 저장합니다.

3. 링크 저장 + 썸네일 + 카테고리 기능
- 참고 레퍼런스: save-links (`https://github.com/praveenjadhav1510/save-links?utm_source=chatgpt.com`)
- 기사/유튜브 URL 입력 기능을 추가합니다.
- 썸네일 URL과 기본 메타데이터를 생성해 `links`에 저장합니다.
- 수동 카테고리 태깅을 `categories`, `link_categories`로 관리합니다.

4. OpenAI 기반 자동 카테고리 기능(추가 기능)
- 저장된 스크랩의 제목/텍스트를 OpenAI API로 분석합니다.
- 카테고리 생성/할당 제안을 신뢰도와 근거와 함께 반환합니다.
- 신뢰도가 낮으면 사용자 확인 후에만 DB에 반영합니다.

5. 권장 구현 순서
- 1단계: OCR 파이프라인 + 편집 캔버스
- 2단계: 링크 저장 + 썸네일 + 수동 카테고리
- 3단계: OpenAI 자동 카테고리 제안 + 검토/승인 플로우
