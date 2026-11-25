# REA — progress

Tick a phase only when it is finished. After ticking, add 3-5 lines of notes under it:
what was built, and known issues.

- [ ] Phase 0 — Setup and study (project setup, Excalidraw behaviour notes, architecture doc)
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

### Phase 0 - in progress (not ticked yet)

Done: git repo, Next.js 16 + React 19 + Tailwind 4 + ESLint (TypeScript strict), Prettier, scripts
(`dev`, `build`, `lint`, `typecheck`, `test`, `format`), Vitest with a `clamp` sample test (RED then GREEN).
Still to do: add Zustand, add Playwright with one smoke test (RED then GREEN), study Excalidraw's
behaviour on the live site and write `docs/excalidraw-notes.md`, write `docs/architecture.md`.
Notes: `typecheck` runs `next typegen` first because Next 16 generates types such as `LayoutProps`.
`AGENTS.md` (from Next) says to read `node_modules/next/dist/docs/` before writing Next-specific code.
