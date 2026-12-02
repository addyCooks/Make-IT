# Make IT architecture

A plain-language map of how Make IT fits together. It will grow phase by phase; when a decision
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
    board/           the board screen: canvas, toolbar, zoom and undo controls, text editor, and
                     the hooks that turn pointer / keyboard input into pan, zoom, drawing, text,
                     selecting and editing
      panel/         the properties panel (colours, fill, line, font, opacity)
      menu/          the menu, the export and clear dialogs, and the download / open actions
  lib/
    geometry/        pure maths with unit tests: clamp, screen<->scene, zoom, grid, bounds, rotate,
                     snap to angle, distances, arrowheads, rounded corners
    elements/        element types, creating and updating elements, hit-testing,
                     bounds of rotated elements, arrow binding                 (Phases 2-3)
    tools/           tool list and key shortcuts, drag-to-shape maths, what happens when
                     the text editor closes, the editing shortcut map          (Phases 2-3)
    scene/           pure editing logic that returns patches: selection rules, move /
                     resize / rotate maths, handles, groups, layers, clipboard JSON,
                     "what did this press land on"                             (Phase 3)
    render/          draw functions: board frame, elements, rough.js drawings, pen outlines,
                     text layout, the cache, the render scheduler, culling     (Phases 1-2, 6)
    spatial/         the grid index for fast "what is here?" questions         (Phase 6)
    boards/          who may do what, the boards API, invite links, thumbnails   (Phase 8)
    supabase/        the Supabase settings and the browser's client             (Phase 8)
    auth/            where people go after signing in                           (Phase 8)
    perf/            frame statistics, FPS meter, frame throttle, benchmark
                     report tables                                             (Phase 6)
    dev/             seeded stress-test shapes (used by the dev panel and the
                     benchmark)                                                (Phase 6)
    history/         undo / redo stacks, restoring an earlier scene state       (Phase 4)
    style/           which settings apply to which elements, changing many at once,
                     the common style of a selection, colour codes, the panel's
                     choices, dark theme colours                               (Phases 4-5)
    export/          .makeit file format and validation, SVG and PNG export, file names (Phase 5)
    storage/         autosave scheduler, saved-board loading, IndexedDB storage (Phase 5)
    collab/          scene <-> Yjs mapping, the store binding, undo, rooms, presence,
                     identity and connection status                            (Phase 7)
    branching/       diff, three-way merge, branches and snapshots in storage,
                     the compare view's outlines                               (Phase 9)
    codegen/         the drawing read as an ER diagram or a component tree, and the
                     PostgreSQL, Prisma and React files made from it           (Phase 10)
    ai/              the board as text, all the prompts (prompts.ts), the score reader,
                     the rate limiter, the AI provider (Groq) and the server handlers (Phase 11)
    interview/       the browser's side: the route client and the clock         (Phase 11)
    interviews/     saving, listing and deleting past interviews in the account (Phase 11)
  store/             Zustand stores (UI state only)
e2e/                 Playwright end-to-end tests
server/              small sync server (y-websocket protocol), an npm workspace (Phase 7, 8)
supabase/            database migrations and the tests of their security rules  (Phase 8)
dev-backend/         a pretend Supabase for development and the tests           (Phase 8)
docs/                notes, this file, progress, performance numbers, deploy steps
```

Today `src/app`, `src/components/board`, `src/lib/{geometry,elements,tools,render,scene,history,style,export,storage,spatial,perf,dev,collab,boards,supabase,auth,branching,codegen,ai,interview,interviews}`,
`src/store`, `e2e` and `bench` exist. The other folders are created when their phase needs them, not before.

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
  seed: number; // fixes the hand-drawn wobble, so a shape looks the same on every redraw
  // bookkeeping
  version: number; // +1 on every change. Used to decide who wins when merging.
  isDeleted: boolean; // deleted elements stay in the scene (hidden) so merges and undo work
  groupIds: string[]; // innermost group first
}
```

Type-specific extras: `text` has `text` (lines separated by `\n`), `fontSize`, `fontFamily` (`hand`,
`sans` or `mono`, mapped to CSS font stacks), `textAlign` and `lineHeight`; `line`/`arrow` have `points`,
`startArrowhead`, `endArrowhead` and `startBinding` / `endBinding`; `pen` has `points`.

**Arrow binding** (decided in Phase 3): a binding is only `{ elementId }`, the id of the shape (rectangle,
diamond, ellipse or text) an arrow end sticks to. Where the arrow meets the shape is worked out every time
from the positions: the end sits on the outline, on the line from the other end (or the other shape's
centre) towards this shape's centre, 4 units short of it. So the arrow follows when the shape moves, is
resized or turned, and Phase 10 can read "which shape connects to which" straight from the ids. Rounded
corners are treated as sharp. Moving, resizing or turning an arrow without its shapes lets go of them. **For lines, arrows and pen strokes the element's box (x, y, width, height) is always the
box around its points, and the points are stored relative to its top-left corner.** That keeps rotation
(around the centre of the box) and hit-testing the same for every type. Elements are created with
`createElement` and changed with `updateElement`, which returns a copy with `version + 1`, or the very
same object if nothing changed.

**Scene** = `{ elements: Element[] }`. Array order is the stacking order (back to front). In the shared
document (Phase 7) the order is stored as a list of ids and read back into this array (section 6).

**Viewport** = `{ scrollX, scrollY, zoom }`. It is not part of the scene, because each person has their
own view. Zoom is limited to 10%-3000%, using `clamp`. Pure functions in `lib/geometry` convert between
screen and scene coordinates.

## 4. Rendering

- One full-screen `<canvas>`, sharp on high-DPI screens.
- `render()` draws only what is visible (culling) and only when something changed (a "dirty" flag; no
  drawing in an idle loop).
- Hand-drawn shapes come from rough.js and pen strokes from perfect-freehand. Generating those is
  slow, so each element's drawing is **cached by `id + version`** and rebuilt only when it changes.
- Hit-testing ("is this point on this shape?") is a separate set of pure functions with their own
  tests, so selection never depends on the canvas. Unfilled shapes are hit on their outline only, so you
  can click through them; filled shapes are hit anywhere inside.
- A frame is drawn in this order: clear, dotted grid, origin cross, then the scene. `renderBoard` switches
  the canvas transform to scene coordinates before calling `drawScene`, so elements are drawn at their
  scene positions and pan and zoom come from the transform. Each element gets its opacity and its rotation
  around the centre of its box.
- The element being drawn is a **draft** in the scene store (not yet in `elements`). It joins the scene when
  the pointer is released, unless it is too small (a click without a drag) or empty.
- The selection frame, the handles and the box you drag to select are an **overlay** drawn after the scene, in
  plain screen pixels, so they keep their size at any zoom. `buildOverlay` (pure, tested) works out where
  everything goes and `drawOverlay` paints it.
- The canvas publishes `data-viewport`, `data-elements` (a short summary, including `selected`, `angle` and
  whether arrow ends are bound), `data-element-count`, `data-drawn` (how many shapes the last frame drew) and
  `data-handles` (where the handles are on screen) after each redraw. Playwright tests read these instead of
  looking at pixels. Above 500 shapes `data-elements` lists only the selected ones (writing out thousands every
  frame is slow); use `data-element-count` for the total.
- Text on the canvas is drawn on the alphabetic baseline at `(lineHeight - fontHeight) / 2 + ascent`, which
  is where a CSS line box puts it, so text does not move when the text editor (a real `<textarea>`) closes.

**Performance (Phase 6).** Measured numbers are in `docs/performance.md`.

- **Culling.** `visibleSceneBox` turns the viewport and the canvas size into a scene box, and
  `renderElements(ctx, elements, hidden, { visible, extra })` draws only the elements that can touch it.
  "Can touch" uses `paddedBounds` (the turned box of an element grown by its line width, the hand-drawn wobble
  and arrowheads), so nothing is cut off at the screen edge. The draft being drawn is passed as `extra`, not
  appended to a copy of the whole list each frame. Drawings of off-screen elements stay cached, and the cache
  is only pruned when it holds more entries than there are live elements.
- **Spatial index.** `GridIndex` (`src/lib/spatial/grid.ts`) is a uniform grid (256-unit cells). `sync(list)`
  looks only at elements that are not the very same object as before, because the scene never changes an
  element in place. Queries return elements back to front. Elements that cover more than 64 cells go in a
  "big" list that every query checks, and a query box that covers more cells than there are elements just
  looks at all of them. `getSceneIndex` keeps one shared grid; `candidatesNearPoint` and `candidatesInBox`
  return the whole list for fewer than 128 elements, so small boards behave exactly as before. The exact
  tests (`hitTestElement`, `boxContainsBox`) still decide; the grid only picks which elements to test, so the
  answers cannot differ from looking at every element (a property test checks this).
- **Throttling.** `createFrameThrottle` runs the first call of a frame at once and replaces later calls in the
  same frame with the latest one. Selection drags and the hover cursor use it; letting go flushes it before
  the undo step is saved. Redraws are separately coalesced to one per frame by `createRenderScheduler`.
- **Dev tools.** `DevTools` (FPS meter, shapes drawn / total, stress buttons) is loaded by `Board` through
  `next/dynamic` only when `NODE_ENV` is not `production`; the stress shapes come from `makeStressBatch` and
  their ids start with `stress-`.

## 5. State

| What                                          | Where                                  |
| --------------------------------------------- | -------------------------------------- |
| Drawing (elements)                            | Scene. Later inside a Yjs document.    |
| Active tool, selected ids, last used style    | Zustand (`src/store`)                  |
| Open dialog, theme, messages                  | Zustand (`src/store`)                  |
| The board between visits                      | IndexedDB, via autosave                |
| Pan and zoom                                  | Viewport (local only)                  |
| Undo / redo                                   | `lib/history`, later Yjs `UndoManager` |
| Accounts, boards, roles, branches, interviews | Supabase                               |

**How an edit travels (Phase 3).** Everything that changes elements (move, resize, rotate, group, delete,
nudge, ...) is a pure function that returns a list of **patches** (`{ id, changes }`). The scene store's
`updateElements` applies them in one update, bumps versions, and then makes arrows that are attached to a
changed shape follow it. While you drag, every pointer move is recomputed from a snapshot of the elements
taken when the button went down, so a drag never drifts. The selection is a list of element ids in the UI
store, and a group is always selected as a whole (Ctrl/Cmd + click picks one member). Copy puts the
selected elements on the clipboard as JSON text (tagged `rea/elements`), so a paste also works in another
browser tab; pasted text is checked field by field before anything is added.

**How undo works (Phase 4).** The history store remembers the scene (a list of references to elements,
which never change in place, so this costs almost nothing) and the selection from _before_ each step.
A step is opened with `begin` and closed with `commit` (a whole drag, resize, rotation or drawn shape is
one step; a click that changes nothing records nothing), or run in one go with `batch` (delete, group,
paste, a typed text, a style change). Quick changes with the same key become one step, so holding an
arrow key or dragging the opacity slider is one undo. Undo puts the old elements back **with a version
higher than any they had**, because the drawing caches and, later, merging and collaboration rely on
versions only going up; elements added after the step are hidden (deleted elements always stay in the
scene), and the selection comes back with it. (Phase 7 replaced this with Yjs's undo manager so that
everyone only undoes their own changes.

**Style (Phase 4).** `lib/style/properties.ts` says which setting means something for which kind of element
(a line has no fill, only text has a font), applies a change to every selected element it fits as patches
(a text box is measured again when its font changes) and works out what the panel shows for a selection
(the shared value, or MIXED). The UI store keeps the **last used style**: every change in the panel is
remembered, and new shapes and texts start from it, using only the settings their kind has.

**Saving and files (Phase 5).** A board is saved as plain JSON text (the `.makeit` format: `type`, `version`,
the live elements, and, for autosave only, the view, the grid and the last used style). Files saved before the
project was renamed say `type: "rea"` and end in `.rea`; they still open. `parseScene` checks
a file field by field and either gives the elements or a plain sentence saying what is wrong ("Element 3
(rectangle) is broken: x must be a number"); a damaged view or style is dropped piece by piece, never the
whole file. **Autosave** waits for things to go quiet (0.6 s), saves at least every 5 s during a long drag,
never runs two saves at once, and also saves when the page is hidden. It writes to IndexedDB through a tiny
storage interface (a memory version is used in tests). On load the saved board is put back (and the undo
history starts empty); a saved board that cannot be read is copied to a `backup` key and the person is told,
so it is not overwritten. Opening a file or clearing the board is one undoable step. **Export:** SVG is
built from rough.js's own path output (no browser needed, so it is unit-tested), PNG is drawn onto an
offscreen canvas at 1x-3x, both can leave out the background, use the dark theme, or take only the
selected elements. Text is real text in SVG with no font file embedded.

**Themes (Phase 5).** The stored drawing never changes with the theme. In the dark theme every colour is
mapped when it is drawn (`themeColor`: flip the lightness, keep hue and saturation, so black ink becomes
light and a red stays red), by the renderer, the text editor, the colour swatches and the export. The
`dark` class on `<html>` is set by a small script in the page head before anything is painted (so there is
no flash), from the saved choice or else the system setting, and the toggle changes both.

## 6. Collaboration (Phase 7)

The scene lives in a **Yjs document**, which is the source of truth; the plain-data scene store is
what everything that draws or edits talks to. Roles (owner / editor / viewer) are checked on the
server too, not only in the UI (Phase 8). How to run and deploy it: `docs/collaboration.md`.

- **Storage format** (`lib/collab/sceneDoc.ts`). `elements` is a Y.Map from an element id to a small Y.Map of
  that element's fields (so different fields of one shape merge, and the same field ends up equal
  everywhere); `order` is a Y.Array of ids, the stacking order. `version` is **not** shared: every browser
  counts its own, because it only tells the drawing caches that something changed. Points, group ids and
  bindings are stored as whole values. This answers the open question about z-order: a list of ids, not a
  sortable index. Two people changing layers at once can list an id twice; reading removes duplicates and
  ignores ids without an element, and an element missing from the list goes last, so nothing is lost.
  Anything read from the document is validated like a file would be (`validateElement`), so a broken
  element from another browser is skipped instead of breaking the board.
- **The store as a mirror** (`lib/collab/binding.ts`, `store/sceneStore.ts`). Every change made through the
  store computes the next list of elements as before, shows it, and `binding.write` puts only the
  difference into the document in one transaction (origin `LOCAL_ORIGIN`, or `UNTRACKED_ORIGIN` when no
  undo step is open). Changes that arrive in the document from anywhere else (other people, the saved copy,
  undo) are read back once per transaction, looking only at the touched elements; the others stay the same
  objects, so the grid index and the drawing caches from Phase 6 keep working. The binding remembers the
  list the document stands for, so it still writes the right difference if the store was reset behind its
  back (tests do that). `attach(doc)` swaps in another document (a room).
- **Undo** (`lib/collab/docHistory.ts`, `store/historyStore.ts`). Yjs's `UndoManager` tracks only
  `LOCAL_ORIGIN`, so a person undoes only their own steps. Steps are ended by `stopCapturing` at `begin` and
  `commit`, never by a pause; a keyed step (holding an arrow key) stays open for the next one with the same key
  within 700 ms. Each step remembers the selection to bring back. Changes outside a step are shared but not
  undoable (loading a board). A new document gets an empty history. Undoing the drawing of a shape removes it
  from the document (it no longer stays as a hidden element).
- **Server** (`server/createServer.js`). A plain `ws` WebSocket server that speaks the y-websocket protocol
  (sync and awareness messages) using `y-protocols`; rooms in memory, nothing saved, rules listed in
  `docs/collaboration.md`. Written here rather than using `@y/websocket-server`, which is built for the
  unreleased Yjs 14.
- **Session** (`lib/collab/session.ts`). `joinRoom` ties a document to a `WebsocketProvider`, the browser
  copy (`y-indexeddb`, database `rea-room-<room>`), awareness (name, colour, cursor) and the network
  (`navigator.onLine`: offline disconnects, online reconnects). Status is derived by the pure
  `connectionStatus`. `store/collabStore.ts` starts and leaves rooms, shares, renames and fits the view
  once for somebody who joined a board that others started.
- **Screens** (`components/board/collab`). Share button, connection badge, people circles, remote cursors.
  `useRoomFromAddress` joins `?room=` at load; `useCursorBroadcast` sends the mouse position once per frame
  (the frame throttle from Phase 6). Autosave of the personal board is switched off while in a room.

**Accounts, saved boards and roles (Phase 8).** How to set it up and its limits: `docs/accounts.md`.

- **Database** (`supabase/migrations/0001_boards.sql`). `profiles` (made from the GitHub / Google account),
  `boards` (name, thumbnail, `state` = the Yjs document as base64, `updated_at` = last edited),
  `board_members` (owner / editor / viewer; exactly one owner) and `board_invites` (a SHA-256 fingerprint of the
  secret, a role, an expiry, a use limit, revoked). Row level security plus column permissions decide everything: a
  browser can read the list columns of its boards, never `state`; can rename (owner), delete (owner), and join only
  through `accept_invite`. `board_role()` (security definer) keeps the rules from asking themselves in a circle.
  Tested against PGlite in `supabase/rls.test.ts`.
- **Rooms.** A saved board's room is `board-<uuid>` (a quick room can not take that start). The browser sends its
  login as `?token=`; the sync server (`server/createServer.js`, `server/supabaseBoards.js`) asks Supabase who it is
  (`/auth/v1/user`) and what role they have (service role key, only in the server's environment), refuses or lets
  them in, drops a viewer's changes in the sync protocol (everything but "sync step 1"), loads the saved document
  before the first person is served, saves it debounced and on the way out, and re-checks every connection each
  minute. The service interface (`BoardService`) lets tests use a pretend board service.
- **Client.** `lib/supabase` (config, client), `lib/auth/redirect.ts` (only places on this website after signing
  in), `store/authStore.ts` (follows the Supabase login), `lib/boards` (`permissions.ts` = the table of who may do
  what, `api.ts` = every call to the database, `invites.ts` = secrets and their fingerprints, `thumbnail.ts`,
  `time.ts`, `seedRequest.ts`). `store/accessStore.ts` holds the role on the open board; `sceneStore` ignores every
  change and `uiStore` every drawing tool or text editing when it says viewer. `collabStore.startRoom` takes a
  `board` option (login and role) and `leaveRoom` clears the screen so a personal board can come back.
- **Screens.** `app/boards`, `app/boards/[id]`, `app/join/[token]`, `app/auth/callback` (dynamic routes read `params`
  inside `<Suspense>`, which this Next version requires); `components/boards` (dashboard, cards, sign-in, join) and
  `components/board/collab` (saved-board bar, share window, invite links, members list, account buttons).
  A saved board does not use the personal board's autosave. Next keeps the page you left hidden for a moment, so
  two boards can be in the page at once; anything that must not be run twice (the seed for a new saved board) is
  written to survive a room being started twice.
- **Pretend Supabase** (`dev-backend/`). A small Node server that answers the HTTP calls Make IT uses (REST, two
  functions, the login check, a PKCE sign-in page) from memory, for development and the end-to-end tests. It repeats
  the rules by hand and is not a security boundary.

## 7. Branching, code generation and AI

All three read the scene as plain data:

- **Branching** (Phase 9) compares two scenes by element `id`: only in B = added, only in A = removed, same id
  with different content = changed. (Content, not `version`: a version is a counter that each browser keeps for
  itself, so it can not tell two browsers' edits apart.) Merge is three-way, using the board as it was when the
  branch was made as the common ancestor, and asks the user about elements changed on both sides. Branches of
  the personal board live in the browser's IndexedDB next to the autosave. See `docs/branching.md`.
- **Diagram to code** (Phase 10) is pure logic (no AI): read the scene as boxes (a rectangle and the text whose
  middle is inside it) and arrows (their bindings), then generate PostgreSQL, a Prisma schema, or component files
  (downloaded as a zip). Every problem is a message with the shapes it is about. See `docs/diagram-to-code.md`.
- **AI interviewer** (Phase 11): a pure function turns the scene into a short text description. Server routes
  (never the browser) ask the AI with the key from `.env.local`; today that AI is Groq (free) behind a small
  `ChatProvider` interface, so a better paid one can be added later as another provider. All prompts live in
  `src/lib/ai/prompts.ts`. Past interviews are saved in the account (a new table with its own security rules). See
  `docs/interview.md`.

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

**Fonts.** The handwriting font is Kalam (SIL Open Font License 1.1, from the `@fontsource/kalam` package;
the licence is in `docs/licenses/Kalam-OFL.txt`), latin letters and the regular weight only, 24 KB. The
layout's CSS declares it and the board asks the browser to load it as soon as it opens (`ensureFontsLoaded`,
with a 2 s timeout so a slow font never blocks anything). Text boxes are measured with the font, so
three things follow: the renderer forgets its cached text sizes when the font arrives (`invalidate`), a saved
board or an opened file waits for the font and has its text boxes re-fitted (`refitTexts`, which also moves
arrows attached to a text), and a PNG export waits for the font. An SVG that has text in this font carries
the real font file inside it as a data address (found through the page's own stylesheets, because the
build renames the file), so it looks the same where the font is not installed. If the font cannot load,
the system handwriting fonts behind it in the stack are used.

**Phones, touch and the keyboard (Phase 12).**

- The buttons along the top are one wrapping row (`Board.tsx`), not several boxes pinned to corners, so on a narrow
  screen they wrap instead of lying on top of each other. Below 1280 px the tool row sits at the bottom edge; the side
  panels, the toast and the style panel start below the buttons. Below 640 px the Share and Branch buttons show only
  their icon (the words stay for screen readers), the undo and zoom buttons grow to finger size, and the style panel
  opens from a "Style" button because it would cover the drawing.
- Touch: the canvas has `touch-action: none`, so the page never scrolls or zooms under a finger. One finger draws,
  or pans when the hand tool is picked. A second finger cancels whatever the first one was doing and the two become a
  pinch (`useBoardInput`, with the maths in `lib/geometry/gestures`). A finger takes a handle from 20 px away, a mouse
  from 6 (`TOUCH_HANDLE_HIT_RADIUS_PX`), because a fingertip covers what it touches.
- Keyboard and screen readers: every control has a name (checked against the browser's accessibility tree in
  `e2e/accessibility.spec.ts`), dialogs keep Tab inside them and give the focus back when they close (`Modal`,
  `lib/a11y/keyboard`), drop-down menus open on their first item and move with the arrow keys (`useMenuKeys`),
  and the side panels take the focus when a button opens them and close with Escape (`usePanelKeyboard`).
  Press `?` anywhere for the list of shortcuts (`lib/tools/shortcutHelp`, tested so it cannot list a key that does nothing).

## 10. Open decisions (answer in the phase that needs them)

- How to store z-order once many people edit at once: decided in Phase 7, a list of ids (see section 6).
- How to store pen strokes compactly for big boards - not needed in Phase 6 (culling and the grid were
  enough for 5,000 mixed shapes); revisit if a board with very long strokes is slow to save or send.
- Whether to also bundle a sans and a mono font. The handwriting font is bundled (see Fonts, section 9);
  the "Sans" and "Mono" choices still use the computer's own fonts, so text in them can look different
  on another computer and an exported SVG only names them.
