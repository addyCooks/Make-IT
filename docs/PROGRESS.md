# REA — progress

Tick a phase only when it is finished. After ticking, add 3-5 lines of notes under it:
what was built, and known issues.

- [x] Phase 0 — Setup and study (project setup, Excalidraw behaviour notes, architecture doc)
- [x] Phase 1 — Canvas engine (infinite canvas, pan/zoom, coordinate maths, render loop)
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

### Phase 1 - done

- Built: pure maths in `src/lib/geometry` (screen/scene conversion, pan, zoom around the cursor with 10%-3000%
  limits, wheel and pinch gestures, dotted-grid spacing, high-DPI canvas size); a render scheduler that redraws only
  when something changed; a viewport store; `renderBoard` (grid + origin cross); and the `/board` page with a
  full-screen sharp canvas, a zoom % button (click = back to 100%) and a grid switch. 90 unit + 3 e2e tests.
- Controls: scroll/trackpad pans; Ctrl/Cmd + wheel or trackpad pinch zooms at the cursor; Space + drag or middle
  mouse pans; two-finger touch pinches and pans.
- Known issues: (1) the touch pinch code is unit-tested as maths but has no e2e test and was not tried on a real
  touch screen. (2) One-finger touch does not pan (kept free for drawing in Phase 2). (3) The view is not saved
  across reloads yet (Phase 5). (4) Next warns about a stray `package-lock.json` in `C:\Users\youar`; fix by setting
  `turbopack.root` or removing that file. (5) `devIndicators.position` is `bottom-right` (dev only) so the badge
  does not cover the zoom controls.
