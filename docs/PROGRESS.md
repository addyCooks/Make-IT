# REA — progress

Tick a phase only when it is finished. After ticking, add 3-5 lines of notes under it:
what was built, and known issues.

- [x] Phase 0 — Setup and study (project setup, Excalidraw behaviour notes, architecture doc)
- [ ] Phase 1 — Canvas engine (infinite canvas, pan/zoom, coordinate maths, render loop)
- [ ] Phase 2 — Shapes with the hand-drawn look (rough.js shapes, pen, text, toolbar, hit-testing)
- [ ] Phase 3 — Selection and editing (select, move, resize, rotate, group, layers, copy/paste, bound arrows)
- [ ] Phase 4 — Undo/redo and properties panel
- [ ] Phase 5 — Saving, export, dark mode (IndexedDB, PNG/SVG/.rea, import, dark mode)
- [ ] Phase 6 — Performance (culling, spatial index, FPS numbers in docs/performance.md)
- [ ] Phase 7 — Real-time collaboration (Yjs, y-websocket server, cursors, offline)
- [ ] Phase 8 — Accounts, saved boards, roles (Supabase auth, dashboard, owner/editor/viewer)
- [ ] Phase 9 — Git-style branching (fork, compare, merge, snapshots)
- [ ] Phase 10 — Diagram to code (ER -> SQL/Prisma, component tree -> folders)
- [ ] Phase 11 — AI system design interviewer (interview mode, score, saved interviews)
- [ ] Phase 12 — Polish, deploy, README

## Notes

### Phase 0 - done

- Built: git repo; Next.js 16 + React 19 + Tailwind 4 + ESLint (TypeScript strict); Prettier; Zustand with a small UI
  store; Vitest (9 unit tests, RED then GREEN each time); Playwright (2 e2e tests); `docs/excalidraw-notes.md`
  (live-site study, no source code read) and `docs/architecture.md`.
- Scripts: `dev`, `build`, `lint`, `typecheck` (runs `next typegen` first), `test`, `test:e2e`, `format`, `format:check`.
- Known issues / to remember: (1) the project sits inside OneDrive, so `node_modules` syncs to the cloud - consider
  moving it out. (2) `.gitignore` ignores `.env*`; add `!.env.example` when that file is first created (Phase 11).
  (3) `AGENTS.md` says to read `node_modules/next/dist/docs/` before Next-specific code. (4) e2e tests use port 3100.
  (5) Some Excalidraw behaviours in the notes are marked "not re-checked"; verify them while building Phases 2-3.
