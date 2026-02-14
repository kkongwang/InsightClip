---
name: "windows-electron-react-ts-vite-sqlite"
description: "Use when building or maintaining a Windows desktop app with Electron + React + TypeScript + Vite + SQLite, including project setup, IPC architecture, DB schema design, packaging, and local quality gates."
---

# Windows Electron Stack

Windows desktop app workflow for this stack:

1. Electron
2. React
3. TypeScript
4. Vite
5. SQLite

## When to use

- User asks to create, run, debug, or package a Windows app with the above stack.
- User needs architecture guidance for main/preload/renderer separation.
- User needs local DB schema and CRUD flow with SQLite.

## Default architecture

1. `main` (Electron main process): app lifecycle, BrowserWindow, file system access, secure IPC handlers.
2. `preload` (context bridge): expose minimal typed APIs to renderer.
3. `renderer` (React + Vite): UI only, no direct Node privileged access.
4. `db` layer: SQLite access in main process; renderer reaches DB only through IPC.

## Security rules

- Keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` unless a clear reason exists.
- Validate all IPC request payloads before DB access.
- Use parameterized SQL only; never string-concatenate user input.
- Never store secrets in source code. Use `.env` for local secrets only.

## SQLite guidance

Recommended tables:

1. `captures`
2. `links`
3. `categories`
4. `link_categories`

Store auto-classification confidence and rationale fields. Low confidence results should require explicit user confirmation.

## Implementation workflow

1. Confirm feature scope and affected layer (`main`, `preload`, `renderer`, `db`).
2. Design typed IPC contract first (request/response/error shape).
3. Implement DB migration/query in main process.
4. Expose minimal bridge API in preload.
5. Connect renderer UI with strong types and loading/error states.
6. Run quality gate: `lint`, `typecheck`, `test`.
7. Record at least 3 manual test scenarios for the feature.

## Definition of done

- Feature behavior works in Windows app runtime.
- IPC boundary remains least-privilege and typed.
- DB writes/reads are verified.
- `lint`, `typecheck`, `test` pass.
- Manual test scenarios (3+) are documented.

## Response style for this skill

- Prefer practical, step-by-step execution over generic theory.
- Show exact file-level changes and command sequence.
- Keep scope tight; avoid broad refactors unless requested.
