<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This project uses Next.js 16.x. APIs and conventions may differ from older versions.
Before changing framework-level behavior, consult docs in `node_modules/next/dist/docs/`.
<!-- END:nextjs-agent-rules -->

# AGENTS.md

Guidelines for autonomous coding agents working in this repository.
Scope: entire repository root (`/`).

## 1) Project Snapshot

- Stack: Next.js 16 (App Router), React 19, TypeScript strict mode, Tailwind CSS v4.
- Rendering: chat UI with Streamdown markdown (`streamdown`, `@streamdown/code`, `@streamdown/math`, `@streamdown/mermaid`, `@streamdown/cjk`).
- API routes live in `src/app/api/*/route.ts`.
- No dedicated test framework is configured yet.

## 2) Source Layout

- `src/app/page.tsx`: main chat page (state, streaming handling, modal, UI wiring).
- `src/app/layout.tsx`: app shell + metadata.
- `src/app/globals.css`: Tailwind import + global styles + Streamdown styling hooks.
- `src/app/api/chat/route.ts`: proxy to upstream chat endpoint.
- `src/app/api/mock-chat/route.ts`: SSE mock stream for demo mode.
- `src/app/api/models/route.ts`: model list querying.
- `src/components/chat/*`: reusable UI pieces (icons, markdown renderer).
- `src/lib/chat-helpers.ts`: helper utilities for conversations/attachments.
- `src/types/chat.ts`: shared type definitions + defaults + storage keys.

## 3) Build / Lint / Test Commands

Run from repository root (`E:\MyAI\lets-chat`).

- Install deps: `npm install`
- Dev server: `npm run dev`
- Production build: `npm run build`
- Start prod server: `npm run start`
- Lint all: `npm run lint`

### Tests (current state)

- There is currently **no** `test` script and no test runner configured.
- Do not invent fake passing test commands in PRs; report that tests are not configured.

### Single-test guidance (when tests are added)

If a test runner is introduced later, prefer single-file execution:

- Vitest pattern: `npx vitest run path/to/file.test.ts`
- Jest pattern: `npx jest path/to/file.test.ts`
- Script forwarding pattern: `npm test -- path/to/file.test.ts`

Document whichever runner is actually added in `package.json` scripts.

## 4) Required Pre-PR Validation

For any non-trivial change, run:

1. `npm run lint`
2. `npm run build`

If build fails due to external network/font fetches, note that explicitly in output.

## 5) TypeScript & Typing Rules

- TS is strict; keep types explicit at boundaries (API payloads, parser outputs, helpers).
- Prefer `type` aliases for object shapes in this codebase.
- Use discriminated unions where applicable (`kind`, `role`, etc.).
- Avoid `any`; if unavoidable, keep it narrowly scoped and comment why.
- Keep shared types in `src/types/*`; avoid duplicating shapes across files.

## 6) Imports & Module Conventions

- Use absolute alias imports via `@/*` (`tsconfig` path mapping).
- Keep imports grouped: external packages first, then internal modules.
- Keep import lists minimal; remove unused imports immediately.
- Prefer named exports for reusable helpers/components.

## 7) Naming Conventions

- Components: `PascalCase` (`MessageMarkdown`, `LogoIcon`).
- Variables/functions: `camelCase`.
- Constants: `UPPER_SNAKE_CASE` for true constants (`STORAGE_KEYS` style acceptable object consts).
- API route files must remain `route.ts` under App Router folders.
- Boolean names should read naturally (`loadingModels`, `mockMode`, `showApiKey`).

## 8) Formatting & Style

- Follow existing formatting (2 spaces, semicolons, double quotes in TS/TSX).
- Keep functions focused; extract helpers if block grows too large.
- Avoid deep nesting when early returns are possible.
- Keep comments concise and only for non-obvious behavior.

## 9) React / Next.js Guidelines

- Use Client Components only where browser APIs/state are required.
- Keep server logic in route handlers under `src/app/api`.
- For streaming handling, preserve protocol compatibility:
  - SSE (`text/event-stream`) parsing rules
  - plain text stream fallback behavior
- Avoid introducing deprecated Next.js APIs; check local docs first.

## 10) Error Handling

- Validate incoming request payloads in API routes.
- Return consistent JSON error shape: `{ error: string }`.
- Use meaningful status codes (`400`, `500`, upstream status passthrough when relevant).
- In UI, surface actionable user-facing errors (`setError`, `setTestResult`).
- Never swallow important failures silently.

## 11) API / Networking Conventions

- Normalize `baseUrl` with trailing slash removal before appending paths.
- Keep endpoint composition centralized per route when practical.
- Do not leak secrets in logs or rendered UI.
- Respect stream termination markers (`[DONE]`) for SSE flows.

## 12) UI / UX Conventions

- Maintain current design language: colorful gradients + bordered cards + subtle shadows.
- Ensure all clickable controls show pointer affordance.
- Preserve responsive behavior (desktop sidebar + mobile drawer).
- Keep long-content handling robust (code/table horizontal scroll, no layout breakage).

## 13) Streamdown-Specific Notes

- Markdown renderer is `Streamdown`; do not reintroduce `react-markdown`.
- Keep plugin wiring in `message-markdown.tsx`:
  - `@streamdown/code`
  - `@streamdown/math`
  - `@streamdown/mermaid`
  - `@streamdown/cjk`
- Keep required `@source` directives in `globals.css` for Tailwind class detection.

## 14) Security & Data Handling

- API keys are user-provided and sensitive; never persist outside intended local storage usage.
- Do not commit secrets, tokens, or environment dumps.
- Avoid introducing telemetry/external calls without explicit requirement.

## 15) Cursor / Copilot Rule Files

Checked in this repository:

- `.cursorrules`: **not present**
- `.cursor/rules/`: **not present**
- `.github/copilot-instructions.md`: **not present**

If these files are added later, update this AGENTS.md and follow them as higher-priority repository conventions.

## 16) Agent Working Agreement

- Make minimal, targeted diffs.
- Do not change unrelated behavior while fixing a specific issue.
- Update docs/comments when behavior meaningfully changes.
- When uncertain about product intent, choose safe defaults and report assumptions.
