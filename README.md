# InsightClip

Electron + React + TypeScript + Vite + SQLite desktop app for:

1. OCR screen capture and editable text canvas
2. Link saving with thumbnail metadata
3. Manual category tagging
4. OpenAI-based category suggestions with approval flow

## Stack

1. Electron
2. React
3. TypeScript
4. Vite
5. SQLite (`better-sqlite3`)

## Run (WSL2)

```bash
cd /mnt/c/Users/orkay/Desktop/InsightClip
cp .env.example .env
# set OPENAI_API_KEY in .env
npm install
npm run dev
```

## Windows Run/Test Guide

1. Detailed Windows execution and troubleshooting: `docs/WINDOWS_RUN_AND_TEST.md`
2. Reusable test report template: `docs/WINDOWS_TEST_TEMPLATE.md`
3. Very easy Korean user guide: `docs/EASY_USER_GUIDE_KR.md`

## Quality Gate

```bash
npm run lint
npm run typecheck
npm run test
```

## Build And Release Output

Build commands (run in WSL):

```bash
cd /mnt/c/Users/orkay/Desktop/InsightClip
npm run build
```

Create Windows release artifacts in `release/`:

```bash
# unpacked app folder output
npm run dist:dir

# NSIS installer (.exe)
npm run dist:win

# portable executable (.exe)
npm run dist:portable
```

Notes:

1. `release/` is a local artifact folder and is git-ignored.
2. Primary app build outputs are also generated under `dist/`.

## IPC Features

1. `capture:run-ocr`, `capture:list`, `capture:update-text`
2. `links:create`, `links:list`
3. `categories:list`, `categories:create`, `categories:attach-link`
4. `classify:suggest`, `classify:list`, `classify:apply`
