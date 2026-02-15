# Windows 실행/테스트 가이드 (두괄식)

핵심: `OPENAI_API_KEY` 없이도 앱 실행/대부분 기능 테스트가 가능하고, 자동 분류만 제한됩니다. 가장 쉬운 실행 방법은 `dist:portable`로 만든 EXE를 실행하는 것입니다.

## 0) 사용자용 쉬운 설명서

- 초등학생도 따라할 수 있는 가이드: `docs/EASY_USER_GUIDE_KR.md`

## 1) API 키 없이 가능한 테스트 범위

- 가능: 앱 실행, OCR, 텍스트 편집, 링크 저장, 카테고리 생성/연결
- 제한: OpenAI 자동 분류 제안
- 현재 동작: 키가 없으면 분류 결과에 `Needs API Key` 안내를 반환

## 2) 가장 쉬운 방법: EXE 만들기

```powershell
cd C:\Users\orkay\Desktop\InsightClip
npm install
npm run dist:portable
```

- 결과물 위치: `release\InsightClip 0.1.0.exe`
- 실행 방법: EXE 더블클릭

### 참고: portable 빌드가 오래 걸리거나 멈추는 경우

```powershell
npm run dist:dir
```

- 즉시 실행 파일 위치: `release\win-unpacked\InsightClip.exe`
- 실행 방법: EXE 더블클릭

## 3) 설치형 EXE(선택)

```powershell
npm run dist:win
```

- 결과물 위치: `release\` 폴더의 NSIS 설치 파일

## 4) 개발 모드 실행(필요 시)

```powershell
cd C:\Users\orkay\Desktop\InsightClip
copy .env.example .env
$env:ELECTRON_RUN_AS_NODE=$null
npm run dev
```

## 5) 품질 게이트

```powershell
npm run lint
npm run typecheck
npm run test
```
