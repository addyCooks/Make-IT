# REA architecture

A plain-language map of how REA fits together. It will grow phase by phase; when a decision
changes, change this file in the same commit.

## 1. The big idea

```
   user input (mouse, keys, touch)
              |
              v
   +---------------------+      +-----------------------+
   |  tools / actions    | ---> |  SCENE  (plain data)  |  <- the source of truth
   +---------------------+      +-----------------------+
              |                      |            |
              v                      v            v
   +---------------------+   render(scene,   +-----------+
   |  UI state (Zustand) |    viewport)      | storage / |
   |  tool, selection,   |      |            | sharing   |
   |  panels, theme      |      v            | (IndexedDB|
   +---------------------+   <canvas>        |  Yjs,     |
                                             |  Supabase)|
                                             +-----------+
```

Three rules keep it simple:

1. **The scene is plain, serialisable data** (a list of elements). No classes, no functions, no
   canvas objects inside it. That is what makes saving, undo, collaboration and branching easy.
2. **Rendering is a pure function:** `render(ctx, scene, viewport)`. Same input, same picture.
3. **UI state is separate from the scene.** Zustand holds things like "which tool is active",
   never the drawing itself.

## 2. Folder structure

```
src/
  app/               Next.js routes (App Router). Pages stay thin.
  components/        UI chrome: toolbar, properties panel, dialogs. Max ~250 lines per file.
    canvas/          the <canvas> component and its pointer/keyboard handlers
  lib/
    geometry/        pure maths with unit tests: clamp, screen<->scene, bounds, hit-testing
    elements/        element types, creating elements, bumping versions       (Phase 2)
    scene/           add / update / delete, groups, z-order helpers            (Phase 3)
    render/          pure draw functions + rough.js drawing cache              (Phase 2)
    history/         undo / redo                                               (Phase 4)
    export/          PNG, SVG and .rea save/load + validation                  (Phase 5)
    collab/          scene <-> Yjs mapping                                     (Phase 7)
    branching/       diff and merge of two scenes                              (Phase 9)
    codegen/         diagram -> SQL / Prisma / folder structure                (Phase 10)
    ai/              prompts.ts, diagram-to-text, Claude client (server only)  (Phase 11)
  store/             Zustand stores (UI state only)
e2e/                 Playwright end-to-end tests
server/              small y-websocket server for Render                       (Phase 7)
docs/                notes, this file, progress, performance numbers, deploy steps
```

Only `src/lib/geometry`, `src/store` and `e2e` exist today. The other folders are created when their
phase needs them, not before.

Unit tests sit next to the code (`clamp.ts` + `clamp.test.ts`). Browser tests live in `e2e/`.

## 3. The element data model

Every thing on the board is an **element**. All elements share these fields:

```ts
interface BaseElement {
  id: string; // unique and stable. Branching and collaboration both rely on it.
  type: "rectangle" | "diamond" | "ellipse" | "line" | "arrow" | "pen" | "text";
  x: number; // position on the infinite canvas (scene units, not screen pixels)
  y: number;
  width: number;
  height: number;
  angle: number; // rotation in radians
  // style fields
  strokeColor: string;
  backgroundColor: string; // "transparent" or a colour
  fillStyle: "hachure" | "cross-hatch" | "solid";
  strokeWidth: number;
  strokeStyle: "solid" | "dashed" | "dotted";
  roughness: number; // 0 = architect, 1 = artist, 2 = cartoonist
  edges: "sharp" | "round";
  opacity: number; // 0 to 100
  // bookkeeping
  version: number; // +1 on every change. Used to decide who wins when merging.
  isDeleted: boolean; // deleted elements stay in the scene (hidden) so merges and undo work
  groupIds: string[]; // innermost group first
}
```

Type-specific extras (decided in the phase that adds them): `text` has `text`, `fontSize`,
`fontFamily`; `line`/`arrow` have `points` and arrowheads, and `arrow` can bind to the ids of the shapes
at its ends; `pen` has `points`.

**Scene** = `{ elements: Element[] }`. Array order is the stacking order (back to front). If
collaboration needs a different ordering scheme, that is decided in Phase 7 and changed here.

**Viewport** = `{ scrollX, scrollY, zoom }`. It is not part of the scene, because each person has their
own view. Zoom is limited to 10%-3000%, using `clamp`. Pure functions in `lib/geometry` convert between
screen and scene coordinates.

## 4. Rendering

- One full-screen `<canvas>`, sharp on high-DPI screens.
- `render()` draws only what is visible (culling, Phase 6) and only when something changed (a
  "dirty" flag; no drawing in an idle loop).
- Hand-drawn shapes come from rough.js and pen strokes from perfect-freehand. Generating those is
  slow, so each element's drawing is **cached by `id + version`** and rebuilt only when it changes.
- Hit-testing ("is this point on this shape?") is a separate set of pure functions with their own
  tests, so selection never depends on the canvas.

## 5. State

| What                                          | Where                                  |
| --------------------------------------------- | -------------------------------------- |
| Drawing (elements)                            | Scene. Later inside a Yjs document.    |
| Active tool, selected ids, open panels, theme | Zustand (`src/store`)                  |
| Pan and zoom                                  | Viewport (local only)                  |
| Undo / redo                                   | `lib/history`, later Yjs `UndoManager` |
| Accounts, boards, roles, branches, interviews | Supabase                               |

## 6. Collaboration (Phase 7 onwards)

The scene moves into a **Yjs document**, which becomes the source of truth; the canvas re-renders when
it changes. `lib/collab` converts between Yjs and the plain scene (with tests). A small `y-websocket`
server handles live sync, `y-indexeddb` keeps working offline, and Yjs `UndoManager` makes sure each
person only undoes their own changes. Cursors and "who is online" use Yjs awareness.
Roles (owner / editor / viewer) are checked on the server too, not only in the UI (Phase 8).

## 7. Branching, code generation and AI

All three read the scene as plain data:

- **Branching** (Phase 9) compares two scenes by element `id` and `version`: only in B = added, only in
  A = removed, same id with different version = changed. Merge asks the user about elements changed on both sides.
- **Diagram to code** (Phase 10) is pure logic (no AI): parse the scene, then generate SQL, Prisma or
  files.
- **AI interviewer** (Phase 11): a pure function turns the scene into a short text description. A
  server route (never the browser) calls the Claude API with the key from `.env.local`. All prompts live in
  `src/lib/ai/prompts.ts`.

## 8. Testing

- **Pure logic first:** geometry, elements, history, diff/merge, code generation and prompt building all
  get unit tests (Vitest). Every commit follows RED then GREEN (see `CLAUDE.md`).
- **Browser behaviour:** Playwright tests in `e2e/` (draw, select, undo, export, collaboration with
  two browsers, ...).
- **External services are mocked** in tests. The real Claude API and real Supabase are never called.
- Before every commit: `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check`.

## 9. Tooling notes

- Next.js 16 / React 19 / Tailwind 4 / TypeScript strict. This Next version differs from older ones:
  read `node_modules/next/dist/docs/` before writing Next-specific code (see `AGENTS.md`).
- `npm run typecheck` runs `next typegen` first, because Next generates global types such as `LayoutProps`.
- Secrets live only in `.env.local` (git-ignored). Keep `.env.example` current. Note: the starter
  `.gitignore` ignores `.env*`, so when `.env.example` is first added also add `!.env.example` to
  `.gitignore`.

## 10. Open decisions (answer in the phase that needs them)

- How to store z-order once many people edit at once (array order vs a sortable index) - Phase 7.
- Whether bound arrows store target ids only or also an attach point - Phase 3.
- How to store pen strokes compactly for big boards - Phase 6.
