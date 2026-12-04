# Make IT — progress

Tick a phase only when it is finished. After ticking, add 3-5 lines of notes under it:
what was built, and known issues.

- [x] Phase 0 — Setup and study (project setup, Excalidraw behaviour notes, architecture doc)
- [x] Phase 1 — Canvas engine (infinite canvas, pan/zoom, coordinate maths, render loop)
- [x] Phase 2 — Shapes with the hand-drawn look (rough.js shapes, pen, text, toolbar, hit-testing)
- [x] Phase 3 — Selection and editing (select, move, resize, rotate, group, layers, copy/paste, bound arrows)
- [x] Phase 4 — Undo/redo and properties panel
- [x] Phase 5 — Saving, export, dark mode (IndexedDB, PNG/SVG/.rea, import, dark mode)
- [x] Phase 6 — Performance (culling, spatial index, FPS numbers in docs/performance.md)
- [x] Phase 7 — Real-time collaboration (Yjs, y-websocket server, cursors, offline)
- [x] Phase 8 — Accounts, saved boards, roles (Supabase auth, dashboard, owner/editor/viewer)
- [x] Phase 9 — Git-style branching (fork, compare, merge, snapshots)
- [x] Phase 10 — Diagram to code (ER -> SQL/Prisma, component tree -> folders)
- [x] Phase 11 — AI system design interviewer (interview mode, score, saved interviews)
- [x] Phase 12 — Polish, deploy, README

The design refresh (asked for on 2 December 2026, after the project was renamed to Make IT). The pictures the owner chose as
the mood are three landing pages and a whiteboard app: a soft light page with a dotted background, a huge bold headline with
one or two blue words, floating colourful shapes and sticky notes, white rounded cards with soft shadows, and pill buttons.
They are inspiration only: no text, logo or artwork is copied.

- [x] Phase 13 — New look: colours, shapes and type (design tokens; the board, panels, menus and dialogs in the soft look, light and dark)
- [x] Phase 14 — New landing page (nav bar, big headline, floating colourful shapes and notes, feature cards)
- [x] Phase 15 — Colourful shapes (new shapes get random pastel colours; a new palette in the style panel)
- [x] Phase 16 — Sticky notes (a new tool: colourful notes with text, a tilt and a colour choice; saved, shared and exported)
- [x] Phase 17 — Motion (transitions and animations everywhere: buttons, panels, dialogs, toasts, theme change, shapes and notes
      popping in, the landing page; all of it switched off for people who ask for less motion)
- [x] Phase 18 — Polish and ship (phone layout, accessibility and contrast check, new landing pictures, docs, push)

The MCP server (so AI agents can create and edit Make IT diagrams). Step 1 is local; live rooms, saved boards, branch-writing
tools and a hosted server come in later phases.

- [x] Phase 19 — Make IT MCP server (step 1: local, works on .makeit files)
- [x] Phase 20 — Make IT as a connector (a hosted MCP server: sign in with your account, work on your saved boards;
      for Claude and for coding agents)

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

### Phase 2 - done

- Built: the element model (`createElement`, `updateElement`) and hit-testing for every shape (unit-tested,
  with rotation); a scene store with a draft for the element being drawn; rectangle, diamond, ellipse, line,
  arrow (with arrowheads), freehand pen (perfect-freehand) and multi-line text (double-click or the text tool;
  Enter = new line, Esc / Ctrl+Enter / click away = save); a toolbar with icons and number keys 1-8 (plus
  V H R D O A L P T). Shift keeps shapes square or round and snaps lines to 15 degrees. rough.js drawings are
  cached by element id + version and rebuilt only when an element changes. 346 unit + 6 e2e tests.
- Behaviour I chose without checking Excalidraw: the pen stays picked after a stroke (shapes and text go back
  to Selection); a click without a drag draws nothing and keeps the tool; keys 9 and 0 are kept free for
  image and eraser. Excalidraw's own behaviour for these is "not re-checked" in `docs/excalidraw-notes.md`.
- Known issues: (1) You cannot select, move, resize or delete drawn elements yet (Phase 3), undo does not exist
  (Phase 4) and nothing is saved on reload (Phase 5). (2) Text uses system fonts (Segoe Print, Comic Sans, ...),
  so it looks different on each computer; bundle a font before export (Phase 5). (3) Style is the default only
  (dark stroke, no fill, round corners) until the properties panel (Phase 4). (4) Touch drawing with one finger
  is wired but not tried on a real device. (5) A double-click on a shape does not add a label yet (Phase 3).
- Testing notes: e2e tests must wait for `data-elements` before pressing keys (the page ignores input until
  it has started up). Two bugs were found by looking at screenshots, not by tests: diamonds were rounded too
  much, and multi-line text jumped a few pixels when the editor closed. Both are fixed with tests.

### Phase 3 - done

- Built: selecting (click, Shift+click, Ctrl/Cmd+click inside a group, drag a box that takes what is completely
  inside), moving (drag, arrow keys, Shift = 10), resize handles (corners and sides; Shift keeps proportions, Alt
  resizes from the centre), a rotation handle (Shift snaps to 15 degrees), group / ungroup (Ctrl/Cmd+G, +Shift+G),
  layers (Ctrl/Cmd+] and [, with Shift all the way), delete, duplicate (Ctrl/Cmd+D) and copy / cut / paste as JSON on
  the clipboard (also into another tab, tested with two pages). New shapes are selected right after drawing.
  Arrows stick to the shapes at their ends: a binding is just the shape's id, the end meets the outline on the line
  towards the centre, and the arrow follows when the shape moves, resizes or turns (decision recorded in
  `docs/architecture.md`). All the maths is pure code in `src/lib/scene` and `src/lib/elements/binding.ts`.
  561 unit + 11 Playwright tests (select/move/box, resize/rotate, keyboard editing, clipboard, bound arrows).
- Behaviour I chose without checking Excalidraw (its notes say "not re-checked"): arrow keys move 1 unit and Shift
  10; a paste is centred on the screen and the next paste of the same copy lands 20 units further aside; a duplicate
  is 10 units aside; a box selects only what is completely inside it; Escape clears the selection; Ctrl+D/G and
  the layer keys are always swallowed so the browser does not show its bookmark or find bar.
- Known issues: (1) Lines and arrows use the same box handles as shapes; dragging their end points, and attaching an
  existing arrow to another shape, is not built (draw it again to attach it). A short flat arrow has crowded handles.
  (2) Resizing several elements when some of them are rotated is approximate: each element keeps its angle and
  its own width and height are scaled. (3) Rounded corners count as sharp when an arrow meets a shape, so the gap
  can look a little off at a corner. (4) There is no undo yet (Phase 4), so a wrong drag cannot be undone, and no
  Escape-to-cancel a drag or Alt+drag duplicate. (5) Layers, group and delete are keyboard-only until the properties
  panel (Phase 4); labels on shapes (double-click) are still not built. (6) Handles are small for fingers and touch
  selection was not tried on a real device; the hover cursor runs a hit test on every mouse move (the spatial index
  in Phase 6 will make that cheap).
- Testing notes: two real problems showed up in end-to-end runs, not unit tests: pressing the middle of a selected
  shape's edge grabbed the nearby side handle (the frame now sits 8 px out with a 6 px handle reach), and a new
  test step I added broke the step after it. I also found my own full-gate script ignored a failing command once;
  it now stops on any failure, and the Playwright suite is part of it.

### Phase 4 - done

- Built: undo and redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y, and two buttons bottom-left). A whole drag, resize,
  rotation, drawn shape or pen stroke is one step, and so are a delete, group, duplicate, layer change, cut, paste,
  typed text and style change; holding an arrow key or dragging the opacity slider is one step too. Undo brings
  back deleted shapes and the selection, and versions only ever go up (the drawing caches and later merging need
  that). The properties panel (on the right) changes stroke colour, background colour, fill style, stroke width,
  stroke style, sloppiness, edges, opacity and, for text, font and size, for all selected elements at once. It
  shows only the settings that fit what is selected, and shows nothing as chosen where the selection disagrees.
  New shapes and texts start with the style used last (also when you pick it with a tool and nothing selected).
  651 unit + 17 Playwright tests; the maths is in `src/lib/history` and `src/lib/style`.
- Behaviour I chose without checking Excalidraw: the history keeps 100 steps; quick changes of the same kind
  within 0.7 s become one step; stroke widths are Thin 1 / Medium 2 / Bold 4 and font sizes S 16 / M 20 / L 28 /
  XL 36; the fill style row only appears once a background colour is set; the panel appears when a drawing tool
  is picked (it then sets the style of the next shape); the panel is on the right so it does not cover where
  you draw; colours are 10 swatches plus a hex box.
- Known issues: (1) The history is a list of whole-board snapshots, per browser tab, and is empty after a reload;
  Phase 7 replaces it with Yjs's undo manager so people only undo their own changes. (2) The last used style is
  not saved across reloads (Phase 5 saves the board). (3) No eyedropper, no copy / paste style, no text alignment
  setting, and a text box keeps its top-left corner when its font size changes. (4) Pen strokes have no stroke
  style or sloppiness setting (they would not change anything). (5) The panel scrolls in very short windows, and
  nothing is designed for phones yet. (6) The white swatches are there for dark mode, which comes in Phase 5.
- Testing notes: end-to-end runs found two real problems that unit tests could not: the panel at the left
  covered the place where shapes are drawn (moved to the right), and undo and Escape did nothing while the
  opacity slider had focus (fixed with a test). The rest were mistakes in my own tests (an identity check that
  was too strict, one wrong expected width, a step that cleared a selection the next one needed).

### Phase 5 - done

- Built: the board is saved in the browser (IndexedDB) a moment after changes stop and comes back after a reload,
  with the view, the grid and the style used last; a saved board that cannot be read is copied to a backup and
  explained instead of being overwritten. Export (menu > Export image): PNG at 1x / 2x / 3x, SVG and a `.rea`
  file, each with or without the background, in the light or dark theme, and optionally only the selected
  elements, with a live preview; "Save to file" saves a `.rea`. "Open file" checks the file and either shows it
  (one undoable step, the view fits it) or says plainly what is wrong ("Element 3 (rectangle) is broken: x must
  be a number", a newer version, not JSON...). Dark mode (button at the top left) follows the system until you
  choose, starts without a light flash, and flips the canvas colours (black ink becomes light, a red stays red)
  without changing what is stored. Clear canvas asks first and can be undone. 821 unit + 32 Playwright tests,
  including real PNG pixels (size at each scale, white / see-through / dark corner) and an export, clear and
  open round trip; I also looked at an exported PNG, an exported SVG and the dark theme.
- Behaviour I chose without checking Excalidraw: autosave after 0.6 s of quiet (at least every 5 s while
  dragging); the export dialog starts with the background on, the current theme, "only selected" off and 1x;
  the margin round an export is 16 units; exports are named rea-board-YYYY-MM-DD; files over 25 MB are refused;
  opening a file replaces the board (undo brings the old one back) rather than asking first.
- Font follow-up (done after the phase, at your request): the handwriting font is now Kalam (SIL Open Font
  License, `@fontsource/kalam`, 24 KB, licence in `docs/licenses/`), chosen after comparing Kalam, Caveat and
  Patrick Hand at 16, 20 and 28 px. It loads when the board opens, text boxes (also in saved boards and opened
  files) are fitted to it, and an SVG with handwriting text carries the font file inside it, so exports look the
  same everywhere. The "Sans" and "Mono" choices still use the computer's own fonts.
- Known issues: (1) Text in "Sans" or "Mono" uses the computer's fonts, so it can look different on another
  computer and an exported SVG only names those fonts. Only latin letters are in the bundled font; other
  scripts fall back to a system font. (2) There is one saved
  board per browser, and two tabs share it: the last tab to save wins (boards per account come in Phase 8,
  real-time sharing in Phase 7). (3) A change made in the last fraction of a second before closing the tab may
  be lost if the browser does not finish the write. (4) Autosave writes the whole board each time; Phase 6 will
  look at big boards. (5) PNG export stops at 16384 pixels a side (100 million pixels) and says so; an SVG
  has no such limit. (6) The undo history and the selection are not saved. (7) No Ctrl+S / Ctrl+O shortcuts, no
  drag-and-drop of a file onto the board, no copy-image-to-clipboard, and an exported SVG does not carry the board
  inside it, so only `.rea` files can be opened again.
- Testing notes: two real problems showed up only in browser runs: a second tab now opens the saved board (the
  clipboard test had assumed an empty one), and a theme test reloaded before autosave had finished writing, which
  is the same race a person closing a tab quickly could hit.

### Phase 6 - done

- Built: viewport culling (only shapes that can touch the screen are drawn; a 600-shape board looks pixel for
  pixel the same before and after), a uniform-grid spatial index used for hit-testing, box select, arrow
  binding and finding what is on screen, a once-per-frame throttle for drags and hover, a canvas that publishes a
  shape count instead of describing thousands of shapes, and a dev-only panel (FPS, shapes drawn / total, buttons
  that add 1,000 or 5,000 shapes or remove them). 931 unit + 41 Playwright tests.
- Measured before and after with the same benchmark (`npm run bench`, production build, 5 runs each); the raw
  data is in `docs/benchmarks/` and the tables and caveats are in `docs/performance.md`. With 5,000 shapes,
  panning went from 39.5 to 60 FPS (the 60 FPS limit of the test browser) and zooming from 38.3 to 60 FPS; the
  page's JavaScript work per frame fell from about 17.5 ms to 1.7 ms (about 10 times less). With 1,000 shapes it
  was already about 60 FPS; work per frame fell from 5.9 to 1.8 ms.
- Known issues: (1) With every shape in view nothing can be skipped: 1,000 shapes stay at about 50 FPS and 5,000
  rise only from 15.0 to 20.9 FPS. Ideas for later (not done): cache each drawing as a Path2D, or a cheaper
  look while panning a zoomed-out board. (2) The numbers come from headless Chromium with a software renderer on
  one laptop, so the absolute FPS is not what users would see; only the before / after comparison is fair. (3)
  Memory went up a little (JS heap 40.1 to 51.0 MB at 5,000 shapes, one rough reading). (4) Dragging on a big
  board and the one-time cost of building the grid were not timed. (5) Autosave still writes the whole board.
- Behaviour I chose without asking: boards with fewer than 128 shapes skip the grid; the first mouse move of
  each frame is applied at once and the rest of that frame is replaced by the latest one; above 500 shapes
  `data-elements` lists only the selected shapes (`data-element-count` has the total); the dev panel shows in
  development builds unless the address has `?devtools=off`.
- Testing notes: two honest misses. A first check that was meant to prove the drag-release flush was
  not detecting a removal of it (the final state is the same either way, only the undo step differs), so that
  case rests on the throttle's unit tests. And one full end-to-end run failed once on the font-import test and
  passed 20 times afterwards (it waits for a font on a busy dev server); I treated it as a flake and did not change it.

### Phase 7 - done

- Built: the board now lives in a Yjs document (one small map of fields per shape, a list of ids for the
  stacking order; the scene store mirrors it, so drawing, hit-testing and the Phase 6 speed-ups work unchanged);
  undo and redo on Yjs's undo manager, so everybody only undoes their own steps; a small sync server in
  `server/` (an npm workspace, `render.yaml` for Render, `/health`, origin and room-name checks); a **Share**
  button that makes a room link from the board, joining by link, live cursors with names and colours, a list
  of people (click yours to rename), a Connected / Connecting / Reconnecting / Offline badge, and offline work
  that is kept in the browser (y-indexeddb) and sent when the network returns. 1,069 unit tests (the server is
  tested with real clients) and 50 Playwright tests, 9 of them with two separate browsers.
- Behaviour I chose without asking: the room is a copy of your board (your personal board is untouched, autosave
  is off in a room, **Leave** reloads it); what was on the board when you joined cannot be undone; the link is the
  only protection (no accounts until Phase 8); the server keeps nothing, people hand their own copy back when
  they connect; a new room name is 128 random bits; names are random ("Curious Otter") and can be changed;
  undoing the drawing of a shape removes it for good (the old history hid it); a person who joins is shown the
  whole board once, the person who shared keeps their view.
- Known issues: (1) Anyone with the link can edit, there are no view-only links. (2) If all browser copies are lost
  and the server restarted, the room is empty. (3) The server is tested locally and in tests; it has **not been
  deployed to Render** by me, and `render.yaml` and the Vercel setting `NEXT_PUBLIC_SYNC_URL` are untried (the
  steps are in `docs/collaboration.md`). (4) While two people drag the same shape each sees it jump between
  the two positions. (5) Deleted shapes stay in the document, so it only grows. (6) A joiner does not see what
  the others have selected, and touch has no cursors. (7) Typing into a text box that somebody else is also
  editing at the same moment is last-writer-wins for the whole text, not a merge of letters.
- Testing notes: the full-suite font-import test failed twice, both times on the first Playwright run after a
  code change on a cold dev server, and passed on every rerun (it waits for a font and there is a 2 s limit); I
  left it alone. Two of my own test expectations were wrong rather than the code (the view of a joiner is fitted
  to the board, so a cursor is not at the same screen position, and the shapes that were on the board when
  the room started are not undoable). I also removed my own plan to hide undone shapes instead of removing them,
  because Yjs's undo removes them.

### Phase 8 - done

- Built: GitHub / Google sign-in (Supabase, optional: without a project the app works as before), a dashboard
  (make, rename, delete after asking, picture, role, "edited ... ago"), saved boards whose drawing the sync server
  saves to Supabase, invite links with a role, and roles owner / editor / viewer enforced in three places: the
  database (row level security and column permissions, tested against a real Postgres), the sync server (login and
  role checked on connect and every minute, a viewer's changes dropped) and the screens. Details and setup steps
  in `docs/accounts.md`. 1,276 unit tests and 66 Playwright tests, including two browsers where a viewer can
  not draw, can not edit even by talking to the server directly, and loses access when removed.
- Behaviour I chose (you answered the three big questions: the sync server saves, quick rooms stay, no Supabase yet):
  an invite link lasts 7 days and can be used by anybody who signs in; one owner per board, no transfer; the picture
  of a board is made by an owner's or editor's browser 5 s after changes; a viewer sees only the selection and hand
  tools; "Save to my boards" copies what is on screen into a new saved board and leaves the personal board alone;
  the sync server checks roles every minute and the screen every 15 s.
- Known issues: (1) **Nothing was tried against a real Supabase project or real GitHub / Google logins**: the SQL
  runs in an embedded Postgres, the app and server run against a pretend Supabase (`dev-backend/`, a stand-in that
  repeats the rules by hand) with a pretend sign-in page that follows the real PKCE flow. Redirect addresses and
  provider settings may need fixing at the first real login. (2) The login travels in the connection address
  (`?token=`) and is only checked when connecting; roles are re-checked every minute. (3) The end-to-end suite is
  heavy: a different test sometimes times out when the computer is busy (each passes alone), so a failing test gets
  one retry and the run lists it as flaky (this run: properties and persistence). (4) The Render deployment and the
  Vercel / Supabase settings are untried (steps in `docs/collaboration.md` and `docs/accounts.md`). (5) Several editors
  each make the board picture. (6) Not done: email invites, per-person invites, changing the owner, an account page.
- Testing notes: a few things were found by the end-to-end tests, not by thinking: Next 16 needs `params` inside
  `<Suspense>`; pages must not cut the app-wide login connection when they unmount (the next page stuck on
  "Loading"); a new saved board opened empty because its seed was used up by the first of two room starts; my pretend
  backend reused one account per name so boards piled up between tests; leaving a page inside the app did not save the
  last 0.6 s of the personal board (fixed). I also broke the database rules, the server's read-only and load-failure
  protection and the login handling on purpose and checked that the tests fail each time.

### Phase 9 - done

- Built: branches for the personal board, kept in this browser (you chose that): fork (a copy that remembers its
  parent and the fork point), a branch switcher, a compare view with two boards side by side and green (added) /
  red (removed) / yellow (changed) outlines, a three-way merge back into the parent with a "keep mine / keep theirs"
  choice for each conflict, and named snapshots that can be restored (one undoable step). 1,397 unit tests (121 for
  branching: diff, merge, storage, the store) and 9 new Playwright tests (75 in all: fork -> edit -> compare -> merge, with
  conflicts, snapshots, rename, delete). Details in `docs/branching.md`.
- Behaviour I chose: **the diff compares by element id and content, not by version number** (a version is a counter each
  browser keeps for itself since Phase 7, so it can not tell edits apart); merge uses the board as it was at the fork as the
  common ancestor, saves a "Before merging ..." snapshot of the parent first, and moves the fork point so a second merge
  brings only newer changes. Names are 1-40 letters and unique; the main board and a branch with branches of its own can
  not be deleted. Branches are hidden on saved boards and in quick rooms.
- Known issues: (1) Only the personal board has branches; they stay in this browser's storage (clearing site data removes
  them) and do not travel with a `.rea` file. (2) A merge takes everything without a conflict: no picking single
  changes, and a change of layer order alone is not merged. (3) The menu is a list, not a picture of the tree.
  (4) Tried only in Chromium. The end-to-end suite stays heavy: in one full run 12 collaboration and account tests failed
  because the sync server showed "offline"; they pass alone, and the next full run passed (74 + 1 flaky, my own test, which
  read the canvas a frame too early: fixed, 36 of 36 passes in a row). I broke the merge rules, the
  conflict choice and the compare outlines on purpose and checked that the tests fail each time.

### Phase 10 - done

- Built: diagram to code, with no AI. A `</>` button opens a panel on the right that shows the code live (0.2 s after you
  stop drawing). **ER diagram:** rectangles are tables (first line the name, the lines after it columns such as
  "id: uuid pk", "email: text unique"), arrows are foreign keys; output is PostgreSQL and a Prisma schema, each with
  Copy and Download. **Component tree:** rectangles are React components, an arrow means "renders"; output is a folder
  tree and one .tsx file per component, with Copy, Download and the whole lot as components.zip (a small zip writer of
  my own, no new library). A drawing that can not be converted shows plain messages instead (an arrow not connected
  to a table, a bad name, no primary key, a component that renders itself ...); clicking one selects the shapes.
  1,632 unit tests (235 new) and 79 Playwright tests (4 new). Details in `docs/diagram-to-code.md`.
- Behaviour I chose (you answered the four questions: first line = table name, automatic foreign key columns, nested
  folders with a shared/ folder, a switch plus the whole board): a column needs a value unless it says `null`; an arrow
  adds `user_id` (typed like the key it points at) unless the table already has a column written for it ("user_id: uuid fk"
  or "author_id: uuid fk users"); an arrow from a table to itself adds an optional `parent_id`; the arrowhead says which
  table is pointed at; boxes with the same name are one component; children are in left-to-right order; the Prisma output
  has the models only (the generator and datasource blocks depend on the Prisma version).
- Known issues: (1) **The Prisma schema was not run through Prisma itself**; it follows the rules as I know them, so the first
  real use may show something. The SQL, on the other hand, is run in a real PostgreSQL (the embedded PGlite) by the tests, and the
  zip was opened by Python's zipfile and .NET. (2) Not drawn: foreign keys over several columns, many-to-many (draw the middle
  table), enums, indexes, ON DELETE rules, CHECKs; defaults are passed on as written; types with spaces are not read (use
  timestamptz). (3) Rotated shapes are read as if not rotated; the code is worked out again from the whole board after
  each pause, which is slow on a very large board. (4) After clicking a radio button in the panel, tool keys (like 2)
  do nothing until the board is clicked: the keys ignore text fields and buttons. (5) One full end-to-end run
  passed with nothing flaky (the earlier note about a busy computer still applies).

### Phase 11 - done

- Built: a **practice system design interview** for the person using the app, as a demo for you (one free Groq key, no
  paid plans). A chat button starts it: pick a topic (WhatsApp, URL shortener, Uber, Instagram feed, rate limiter, or your
  own) and 30/45/60 minutes, a countdown shows on the board, a panel has the chat with the AI interviewer ("Ask
  interviewer" sends the board as text and the chat and gets one question back; you can reply), and "End interview" gives
  four scores out of 10, the overall, 3 things done well and 3 to improve. Finished interviews save to your account and
  `/interviews` lists, opens, downloads (the board as .rea) and deletes them. The AI runs only in server routes (key in the
  ignored `.env.local`), with a rate limit per visitor. All the prompts are in `src/lib/ai/prompts.ts`. 1,831 unit tests
  (199 new) and 91 Playwright tests (12 new, all against a pretend Groq). Details in `docs/interview.md`.
- Behaviour I chose (you said "just a demo for me, no more questions"): the AI is Groq behind a small `ChatProvider`
  interface (model `openai/gpt-oss-120b` unless `GROQ_MODEL` says otherwise); replies in the chat are allowed and go into
  the score; a saved interview keeps everything (chat, scores, the board as the AI read it, and a copy of the board up to
  1 MB); time up is announced but nothing is cut off; an evaluation the AI gets wrong is asked for once more; 40 questions
  and 10 evaluations per visitor per hour.
- Known issues: (1) **Anybody who can reach the server can use your key** (up to the limits): fine on your own computer,
  but before the app goes online the AI routes need a sign-in gate and per-account limits. (2) The paid "better
  interviewer" (Claude) and subscriptions are **not built**; the provider interface and `AI_PROVIDER` leave room for them.
  (3) The real Groq was tried once by hand (a question and a score came back); nothing was tried against a real Supabase
  project, and the new migration `0002_interviews.sql` must be run there. (4) A free model asks plainer questions and
  scores less carefully than a strong one. (5) The rate limit lives in one server process's memory. (6) `CLAUDE.md` still
  says "Claude API" for the interviewer; I did not change it. (7) One gate run failed once because the embedded PostgreSQL
  was slow to start (its start-up now has 60 s); in the full end-to-end run one older test (a Phase 8 roles test) needed
  its retry (flaky), and everything else passed.
- Testing notes: I broke the board text, the double-save guard, the rate limit, the status codes, the database rules and the
  pretend backend's privacy on purpose and checked that a test fails each time. A first attempt at the clock showed a time
  that was a few seconds old (the end-to-end test found it) and made Next warn about `Date.now()` while rendering; the clock
  now only exists while an interview runs.

### Phase 12 - done

- Built: the **keyboard shortcut help** (press `?`, or the help button, or the menu; a test makes sure it cannot list a key that
  does nothing); **phone and touch support** (the top buttons wrap instead of overlapping, the tools move to the bottom edge
  under 1280 px, one finger pans with the hand tool, a second finger turns a stroke into a pinch, handles can be grabbed from
  20 px away, a Style button opens the style panel); an **accessibility pass** (menus, dialogs and panels work from the keyboard
  and give the focus back); a **landing page** with three animated pictures made by `npm run media:capture`; `docs/deploy.md`
  (Supabase, Render, Vercel, in that order); and the **README** (what it is, features, stack, diagram, run locally, speed numbers,
  test counts). Also fixed two older known issues: tool keys after a radio button (Phase 10 issue 4), and the AI routes now need
  a signed-in person on a public site, with limits per account (Phase 11 issue 1).
- Tests: **1,866 unit tests in 132 files and 113 end-to-end tests, all passing, nothing flaky in the last full run**. Each code
  commit was test first. I broke the touch pan, the finger reach, the phone layout, the accessible names, the focus mark, the
  dialog Tab trap, the menu focus, Escape in the panels and the landing page on purpose, and each time a test failed. One long
  interview test timed out once on a busy computer and passed on retry, so it now has `test.slow()`.
- Known issues: (1) **Nothing was tried on a real phone, a real Supabase project, Render or Vercel**: the phone tests use a
  desktop browser that sends real touch events, and `docs/deploy.md` is untried. The README's live link is a placeholder until
  you deploy. (2) On a phone the style panel is behind a "Style" button and the Share and Branch buttons show only their icon.
  (3) Accessibility was checked with the browser's accessibility tree and keyboard tests, not with a real screen reader, and
  colour contrast was not audited. (4) The interview pictures on the landing page use the stand-in AI of the tests, not the real
  Groq. (5) Still open: `CLAUDE.md` says "Claude API" for the interviewer (it is Groq now); no licence file; Next warns about a
  stray `package-lock.json` in your user folder `C:\Users\youar` (delete it if you do not need it); the paid "better interviewer"
  is not built; and the Phase 7 to 10 known issues above (for example Prisma output not run through Prisma, branches only on the
  personal board).
- Update, 1 December 2026 (after the phase): **deployed**, and issue (1) above is now mostly answered. Vercel, Supabase, Render
  and Groq are all set up by hand (`docs/deploy.md`, "What has been done so far"). On the live site I signed in with GitHub,
  made a saved board, drew on it and found the drawing in Supabase after a reload, used Share, and ran a practice interview
  that was scored and saved. Three things went wrong and are fixed in the docs: Render's `npm ci` refuses the lock file (the
  build command is now `npm install --workspace=server ...`), a free Supabase account allows only two free projects, and a
  saved board stayed on "Connecting..." (Render's log: 401 reading the members) until the secret key was pasted into Render again. Still not tried: a real
  phone, Google sign-in (its button is shown but fails), inviting a second account, the Render Blueprint screen (the service
  was made by hand with the same settings), and a real screen reader.
- Update, 2 December 2026: **renamed to Make IT** (the old working name is explained in `docs/brand.md`). The project's name is Make IT, so every page title, the landing page
  (which now shows the new logo as its heading), the file messages, the README, CLAUDE.md and the docs say so, and
  `src/lib/brand/name.test.ts` fails if the old name comes back. Saved files now end in `.makeit` (named `make-it-board-...`);
  files saved before the rename (`.rea`, `type: "rea"`) and boards already saved in people's browsers still open. The names the
  browser stores things under (IndexedDB `rea`, `rea.identity`), the package names and the Render service `rea-sync-server`
  were kept on purpose, because renaming them would lose people's saved boards or change the server's address. See
  `docs/brand.md`.

### Phase 13 - done

- Built: the new look as design tokens in `src/app/globals.css` (see `docs/design.md`): warm paper `#f6f5f1` under the dotted
  grid, a warm grey scale that replaces Tailwind's zinc (so all 538 grey classes turn warm at once), rounder corners
  (cards and panels 1rem), soft layered shadows, and the app's own font instead of Arial. Also `src/lib/a11y/contrast.ts`
  (WCAG contrast maths) and `src/lib/style/palette.ts` (the six pastel colours and their dark ink, for Phases 14-16).
- Tests: 20 new unit tests (the helper, the palette, and one that reads the CSS tokens: readable text, an even grey scale, round
  corners, soft shadows, pastels in step with the code) and 2 end-to-end tests that look at the page in a real browser (the old theme test now expects the new paper).
  Each was written first and failed before the code. I also looked at screenshots of the board, a dialog and the dark theme.
- Known issues: (1) only the tokens changed: the landing page is not redesigned yet (Phase 14) and nothing moves yet (Phase 17).
  (2) The canvas' own colours (grid dots, selection handles) and the exports keep their old colours on purpose; exports stay on
  white paper and the dark paper stays `#121212`. (3) The brand colour is still the logo's indigo, not the bright blue of the
  pictures: that is one token to change if wanted. (4) Components still hold some one-off `bg-white` and `indigo-*` classes; a
  full cleanup into named styles is not done.

### Phase 14 - done

- Built: a new landing page in the new look (`src/components/landing/`, with `src/app/page.tsx` now only putting the pieces
  together): a floating pill-shaped top bar (logo, a jump to each feature, "My boards", "Open the board"); a huge headline,
  "Draw the design. Make it real.", with the key words in the accent colour, on a dotted page; seven floating pastel shapes and
  sticky notes beside it (on a phone only two sit in a row above the headline); the three standout features as white rounded
  cards with a coloured tag and the picture; six smaller features as pastel cards; a closing indigo call to action and a new
  footer. The words and the decorations live in `content.ts`, away from the markup, so they can be tested.
- Tests: 11 new unit tests (the content and the decorations: pastel colours, never on top of the headline, few on a phone)
  and 6 new end-to-end tests (the headline and its accent colour, the top bar and its links, the floating shapes, the dotted page
  with notes that stay solid, the rounded cards with three tag colours, six different pastels, and the phone layout); the logo
  and heading tests were rewritten for the new layout. Each was written first and failed before the page existed. I also
  looked at screenshots on a laptop, in the dark theme and on a phone, and found and fixed one thing (the fade of the dots was
  also fading the notes).
- Known issues: (1) nothing moves yet: the floating shapes and notes are still (Phase 17). (2) The three pictures inside the
  feature cards were captured before the new look, so they show the old board style (Phase 18 captures them again). (3) The
  decorations hide from `xl` (1280 px) down to a row of two, so a laptop narrower than 1280 px sees fewer floating shapes.

### Phase 15 - done

- Built: new rectangles, diamonds and ellipses get a random pastel fill from the six colours (never the same twice in a
  row); the style panel's Background row is now "none", the six pastels, a warm grey and white, plus a rainbow **Random**
  swatch. Choosing any background switches the random fill off (the next shapes take that colour); Random switches it back on
  and, with shapes selected, gives each its own new pastel as one undo step. In the dark theme a new `themeFill` draws every
  colour at one even dark brightness with its hue and saturation kept, so the pastels stay colourful and light ink on top stays
  readable (before, they turned into muddy brown and maroon). Used by the canvas, the SVG export and the panel swatches.
  See `docs/design.md`.
- Tests: 32 new unit tests (the random picker, the fill logic, the store setting and the Random action, the swatch list, the
  dark fills with readability and colourfulness) and 5 new end-to-end tests in `e2e/colours.spec.ts`. Each was written first
  and failed before the code. Three older end-to-end tests had to change because new shapes are no longer see-through (the
  properties test used old swatch colours and a fill row that is now always visible, and the theme test sampled ink brightness
  through a pastel). I also looked at screenshots in light and dark, and found and fixed the muddy dark fills.
- Known issues: (1) the random setting is not saved with the board: a reload starts random again, and shapes already on a
  board keep their colours. (2) Pastel shapes are filled, so clicking inside one picks it (clicking the empty middle of a
  see-through shape does not): that is the board's existing rule for filled shapes. (3) The stroke colours are unchanged. (4)
  Pictures of the board on the landing page still show the old look (Phase 18).

### Phase 16 - done

- Built: a **Sticky note** tool (toolbar button, keys `9` and `N`). Click on the board and a note appears there, centred on the
  click, in a random pastel (never the same twice in a row, or the colour chosen in the style panel when the random setting is
  off) with a little tilt of its own (0.5 to 3 degrees either way); type the words and press Esc, Ctrl+Enter or click away. The
  letters get smaller as there are more words (26 down to 12), and past that the words are cut short with "…". A new kind of
  element, `sticky` (`StickyElement`: text, font, paper colour in `backgroundColor`, tilt in `angle`), drawn as paper with a
  soft shadow and dark ink in both themes. It can be moved, resized, turned, grouped, duplicated, copied, undone, and arrows can
  stick to it. The style panel shows the six pastels (and a Random swatch), the font and the opacity for a note; "none" is not
  offered, because a note is always on paper. It is saved, shared in a room, kept in `.makeit` files, drawn in SVG and PNG
  exports, shown in the branch compare as "Sticky note", and written into the board text the AI interviewer reads (as a note, or
  as a component when an arrow points at it). See `docs/design.md`.
- Tests: 91 new unit tests (fitting words onto paper, the note colours and tilt, the edit result, the element's defaults,
  validation, clicking and tilting, binding, style rules, canvas drawing, SVG export, the compare labels, the AI text, the board
  summary, the toolbar) and 10 new end-to-end tests in `e2e/notes.spec.ts` (make, key, colours, edit and delete, style panel,
  next-note colour, move and undo, arrow and duplicate, save, file and SVG, and two people in a room). The unit tests were written
  first and failed before the code (RED), then passed (GREEN); the end-to-end tests were written after the editor and tool were
  wired up, and passed first time. I also looked at screenshots in light, in dark and on a phone. One end-to-end test of mine was
  wrong, not the board: a second person who joins a room sees the board centred on the notes, so a click at the old spot landed on
  the note. The full end-to-end run also caught one real side effect: the tenth toolbar button squeezed the phone toolbar's
  buttons to 34.6 px (the finger-size rule is 36), so the buttons no longer shrink and the toolbar is tighter on phones; the
  phone layout test now checks the note button too.
- Known issues: (1) a note does not move or pop in yet (Phase 17). (2) The text box in the editor wraps long words by the
  browser's rules and the board by Make IT's own, so in rare cases (one very long word) a line can break in a different place after
  the editor closes. (3) A note cannot be made smaller than 2 units by dragging a handle (the board's general limit), so a tiny
  note shows no words. (4) A custom colour typed into the hex box is kept as it is, and the ink turns white on paper that is too
  dark for dark ink. (5) The three landing pictures still show the old look (Phase 18).

### Phase 17 - done

- Built: motion everywhere, all of it off for people who ask for less motion (one rule in `globals.css` turns every animation and
  transition off; the board's own animation checks the same setting). Buttons and links ease and sink when pressed; dialogs,
  menus and the toast pop or slide in; the code, interview and style panels slide in; switching theme fades the colours (and
  the board) instead of jumping; a new note pops and a new box settles into place on the board (the canvas draws one more
  frame only while something is arriving, so an idle board still costs nothing); the landing page rises into place, its shapes
  bob each at their own pace, and its cards fade up on scroll and lift under the pointer. See "Motion" in `docs/design.md`.
- Tests: 50 new unit tests (the pop and settle looks, the arrival tracker, drawing a scaled element, the theme fade, and the
  stylesheet's tokens, keyframes and reduced-motion rule) and 8 new end-to-end tests in `e2e/motion.spec.ts` (menu, dialog,
  buttons, panel, theme fade, new box and note, the landing page, and the same pages with less motion). The unit tests were
  written first and failed before the code (RED), then passed (GREEN); the end-to-end tests were written after the code. The
  existing end-to-end tests now run with reduced motion on, so nothing is caught half-way through an animation. Four old
  `themeStore` tests needed their pretend page taught `classList.add/remove`, because switching theme now touches the page's
  classes twice. I looked at screenshots of the landing page and of a new note. The full end-to-end run was 143 passed, 1 flaky (the saved-interview test, passes on retry) and 2 failed twice (the
  `accounts` roles tests "the owner removes somebody" and "an invite that was switched off"); run again on their own they passed
  (3 of 3 for the first, and the second in a re-run of the whole group), and the same group also fails on the code from before
  this phase when the two test workers load the pretend backend together, so I count them as the known flaky ones.
- Known issues: (1) the toast and the Share dialog have the motion classes but no end-to-end test of their own (the stylesheet
  test checks the classes exist). (2) Things only animate in, not out: a closed dialog or panel simply goes. (3) Scroll-driven
  fades need a recent browser (Chrome, Edge); elsewhere the cards just show. (4) The three landing pictures still show the old
  look (Phase 18). (5) Moving between pages (landing, board, boards) is still an instant cut.

### Phase 18 - done

- Built: (1) the phone toolbar: at 320 and 360 px wide the toolbar was cut off (ten 36 px tools need about 380 px), so below
  400 px it is now two rows of five; the board, the landing page, "My boards", "My interviews" and the invite page are checked
  at 320, 360 and 390 px. (2) A contrast audit of what is really drawn, in both themes: it found the grey shortcut number on
  the chosen tool in the light theme (4.31 : 1) and sixteen grey texts with no dark-theme colour (3.2 to 3.5 : 1), now fixed.
  (3) The three landing animations and their still posters were taken again with the new look. (4) The README (sticky notes,
  motion, the new test counts) and `docs/design.md` ("Phones and readability") are up to date.
- Tests: 42 new end-to-end tests: `e2e/phone.spec.ts` (18: three widths) and `e2e/contrast.spec.ts` (24: twelve screens in two
  themes). They were written before the fixes and failed first (RED: 4 phone tests, and 5 light-theme and 3 dark-theme contrast
  tests), then passed (GREEN). No new unit tests: the colour tokens already had them. Final numbers: 2,089 unit tests (all
  pass) and 188 end-to-end tests. The full end-to-end run was 184 passed, 3 flaky (they pass on retry) and 1 failed twice
  ("the owner removes somebody, who is then cut off"). Run again with one worker and no retries, the `accounts` and `collab`
  files passed 25 of 25, so these are the known load-sensitive tests (two workers sharing the pretend backend), not a fault of
  the phase. One unit test (`bigBoard`) failed once in a busy run and passed every time on its own.
- Known issues: (1) the heavy two-browser end-to-end tests (`accounts` roles, `collab`, the saved interview) still sometimes
  fail when the computer is busy; lower `workers` in `playwright.config.ts` if that bothers you. (2) The contrast audit covers
  twelve main screens, not every state (hover and focus colours, and every dialog, are not checked). (3) Nothing was tried on a
  real phone: the phone tests use a desktop browser with touch. (4) The toolbar's two rows on a narrow phone cover a little
  more of the board. (5) The landing animations show the stand-in AI's wording, not a real AI's. (6) The motion limits of Phase 17
  still stand (things animate in but not out; page changes are instant cuts).

### Phase 19 - done

- Built: a local MCP server in `src/mcp/` with nine tools (`create_board`, `describe_board`, `add_nodes`, `add_edges`, `update_node`, `remove_node`, `export_svg`, `board_to_code`, `compare_boards`). An agent gives nodes and edges, never coordinates; a pure layout (dagre does the layering) places them with no overlaps, arrows stay stuck to their shapes, and the words of each arrow are placed so the board reads back correctly. It reuses the app's own pure code (file format, SVG export, interviewer text, diagram to code, branch compare); a test fails if anything under `src/mcp` reaches React or the DOM. Files are only read and written inside one folder; nothing is replaced unless told to; tools run one at a time. Start it with `node scripts/mcp.mjs <folder>` (`npm run --silent mcp -- <folder>`); `docs/mcp.md` has the Claude Desktop settings, the `claude mcp add` command, every tool, limits and security notes.
- Tests: 269 new unit tests in 20 files, all written first and shown failing (RED) before the code (GREEN), including an end-to-end test that starts the real server over stdio and calls the tools like a client (a board built step by step, checked as a valid file). Four bugs turned up while checking the work and each was fixed with a test: words of one arrow read back on another arrow (seen in a rendered picture, and again in the stdio test), starting from another folder (the `@/` imports failed), and two calls at once overwriting each other. Final: 2,358 unit tests, all pass. The end-to-end browser tests were not run (the app is untouched).
- Known issues: (1) local files only: no live rooms, saved boards or accounts, no branch-writing tools, no hosted server (listed as next steps in `docs/mcp.md`). (2) New nodes go below a board and old ones never move, so a board edited many times gets untidy; there is no move or re-layout tool, and no colours or groups. (3) Text size is a careful guess without real fonts (Make IT measures again on open); in a very crowded diagram an arrow can pass over a box and an arrow's words can touch its line; a label that has no room keeps its box size and the answer warns. (4) An edit does not keep the saved view (scroll position, grid) of a file Make IT saved itself.
- Known issues, continued: (5) This computer has only about 0.5 GB of memory free; with seven test workers a test sometimes stalls for tens of seconds and times out (the old `bigBoard` test and, once each, two MCP tests); run `vitest run --maxWorkers=3` if it happens. (6) `npm audit` reports one critical issue (`cross-spawn`) that was already in the lockfile; it was left alone. (7) The first start of the server takes a few seconds because the TypeScript is compiled as it starts; nothing was tried in the real Claude Desktop yet, only the same protocol through the official client.

### Phase 20 - done

- Built: Make IT as a **connector**. A person adds `https://<site>/mcp` in Claude or a coding agent, signs in with their Make IT account (Supabase's OAuth server, a consent page at `/oauth/consent`) and the agent works on their **saved boards** with ten tools (the nine of Phase 19 plus `list_boards`; a board is found by name or id). The endpoint is two functions of a `Request` (`src/mcp/hosted/`) behind three Next.js routes; boards are listed and made with the person's own login (the database decides) and drawn through the existing sync server (its roles decide, and people who have the board open see the changes at once). The logic of every tool moved into pure cores (`src/mcp/core/`) shared by the local and the hosted tools. The consent page's promise is kept by the database (`0003_connector_limits.sql`: an app's login can not delete or rename a board, invite, change members or touch the profile or interviews). Limits: 120 calls a minute and 4 at once per person, answers cut at 100,000 characters, one log line per call without contents. `docs/connector.md` has the use, the one-time setup and a first-try checklist.
- Tests: 169 new unit tests in 17 files (11 of them database tests against a real Postgres (PGlite); all written first and shown failing, then passing), and `e2e/connector.spec.ts` (9 tests): the full chain with a pretend Supabase OAuth server (dev-backend/fakeOAuth.mjs): discovery, registration, the real consent page, PKCE tokens, refresh, deny, sign-in-first, a real MCP client on the real `/mcp` and the real sync server, restrictions straight at the database, another person's agent kept out. The 9 pass against the dev server and against a production build. Final: 2,527 unit tests pass. Things found on the way, each fixed: Yjs loaded twice in the production build once the routes existed (`serverExternalPackages` in `next.config.ts`), a failure while making a server escaped instead of becoming a 500, and the consent page promised a screen to remove an app that does not exist.
- Known issues: (1) **Tried for real once, on 3 December 2026, with Claude Code only.** The one-time Supabase setup was done in the dashboard (`0003_connector_limits.sql` run, its 7 rules checked in `pg_policies`; OAuth server on, authorization path `/oauth/consent`, dynamic registration on after Supabase's risk warning). Claude Code then signed in, showed the connector as connected and `list_boards` returned the account's boards. Both assumptions held: `/auth/v1/user` accepted the app's login (so no change to check with public keys), and the log line had a filled-in `client` (the database limits apply). Still not tried: the Claude app (claude.ai or desktop), a second account, a viewer's board being refused, a tool that changes a board, and the limits being hit with the app's real login. Supabase's OAuth server is in beta, and dynamic registration means anybody can register an app on the project (the consent page and the database limits contain that). (2) The rate limit counts per running copy of the website; two calls on the same board at the same moment are merged but not ordered. (3) No screen to remove an app's access, no cursor when an agent draws, no branch tools; `export_svg` hands back only pictures up to about 70,000 characters; a sleeping free Render server can make the first call wait up to 90 seconds. (4) Two functions (`accept_invite`, `set_board_thumbnail`) are not restricted for an app's login, on purpose (see the migration).
- Known issues, continued: (5) The full end-to-end suite was not run: the connector's 9, accounts, collaboration and interview were. In that combined run 3 older tests failed and passed run alone (two role tests, the saved interview), the same load-sensitive tests as before; this computer has about 0.5 to 0.9 GB of memory free, so run unit tests with `--maxWorkers=3` if one times out (the `add_edges` unit test failed once in a busy run and passed 3 of 3 alone). (6) The pretend OAuth server is not a security boundary. (7) `npm audit` still reports the old `cross-spawn` issue, untouched.

### Sign-in and the Allow page (4 December 2026, after Phase 20)

- Built: the sign-in page only offers the providers Supabase has switched on (it reads `/auth/v1/settings`), so Google, which is **not
  switched on in the live project yet**, no longer sends people to a raw "provider is not enabled" error page; it shows only GitHub until
  Google is set up (steps in `docs/deploy.md`, step 1.3: a Google Cloud OAuth client, then its id and secret into Supabase; the button
  then appears with no new deploy). A provider error that does come back is shown in plain words. The sign-in page and the connector's
  Allow page (and its "did not work" card) now wear the website's look; see `docs/design.md`.
- Tests: `src/lib/auth/providers.test.ts` (9) and `src/lib/oauth/permissions.test.ts` (3), `e2e/auth-look.spec.ts` (10) and the Allow page in
  `e2e/contrast.spec.ts`; the unit files failed first (modules missing) and 6 of the 10 browser tests failed (RED), then all passed (GREEN).
- Google set up (4 December 2026, by the owner, with a guide): a Google Cloud project "Make IT", a Web application client, and its id and
  secret pasted into Supabase. The live sign-in page now shows "Continue with Google" by itself, and pressing it reaches Google's own
  sign-in page with no `redirect_uri_mismatch`. The Google app is still in **Testing** mode (Google will not let an app be published
  without a homepage and a privacy policy address on its Branding page, and Make IT has no privacy page yet), so only the people listed
  under **Audience > Test users** can sign in with Google.
- Known issues: (1) A full Google login, through to a saved board, was not tried yet (only the start of it was). (2) Google's client
  secret was pasted into a chat once by mistake; replacing it (Google Cloud > Clients > add a new secret, paste it into Supabase, turn
  the old one off) is still to do. (3) Publishing the Google app needs a privacy page. (4) If Supabase's settings call fails, both
  buttons are shown, as before.

### The landing page, every screen size and the interview panel (4 December 2026, after Phase 20)

- Built: (1) The landing page now covers the whole project. A new connector section shows the site's own `/mcp` address with a
  Copy button, the three steps to add it (add the address, sign in, Allow), the ten tools and the limits, plus the local server;
  "Connector" joined the top bar; the "also" cards went from 6 to 12 (saved boards and roles, colour and dark theme, the local
  server, offline, export and import, keyboard and phone) under the heading "And a lot more". A unit test fails if the landing
  page's tool list stops matching the real `HOSTED_TOOLS`. (2) The board on every screen: menus open above the side panels, the
  branch menu stays on the screen on phones, the code and interview panels no longer cover the drawing tools on phones, tablets or
  phones on their side, the style panel is shorter where space is tight, the share row wraps at 320 px and the interview clock
  fits there. (3) A finished practice interview no longer pops its panel open on every visit to `/board`; one that is still running
  does (its clock and chat come back).
- Tests: `connectorContent.test.ts`, extra cases in `content.test.ts` and `interviewStore.test.ts` (the finished one failed first,
  RED); `e2e/screens.spec.ts` (33 tests: 11 screen sizes x board states, the landing page's top bar, a saved board's top bar), with
  helpers in `e2e/support/`; `e2e/home.spec.ts` and `e2e/interview.spec.ts` updated. The screen test first found the real defects
  above (RED), then passed (GREEN). Final: 2,575 unit tests and 265 end-to-end tests listed; prettier, typecheck, lint and
  `npm run build` clean; the unit suite and the new and changed browser files pass.
- Known issues: (1) Not covered: phones narrower than 320 px or shorter than 360 px, screens wider than 1920 px, and nothing was
  tried on a real phone. (2) In full end-to-end runs the role tests of `e2e/accounts.spec.ts` (and, once, `collab.spec.ts`) sometimes
  take over 30 seconds on this nearly full disk and pass on their retry or alone; the same happened with this work put aside, so it
  is the old load sensitivity (the cause was not tracked down). (3) Google is still in Testing
  mode, and its client secret is still to be replaced (see the section above).

### The privacy page (4 December 2026, after Phase 20)

- Built: `/privacy`, a plain-words privacy page: a short version, then twelve sections (who runs Make IT, drawing without an account,
  signing in with GitHub or Google, saved boards and sharing, the AI interviewer, the AI connector, who else handles information,
  what stays in the browser, deleting, children, changes, contact). It has the sign-in page's look (see `docs/design.md`) and is
  linked from the home page's footer and from a line under the sign-in card. Its words are in `src/components/privacy/privacyContent.ts`
  and were checked against the code: what the AI is sent (topic, time left, the board as words, the chat; no name or email), what the
  tables keep, the 7-day invite default, the 30 minutes a room is kept, the connector's log line, no cookies and no analytics tools.
  Contact is the project's GitHub issues page, not an email address (add one if you want to be reachable privately).
  `docs/deploy.md` step 1.3.4 says how to use it to publish the Google app.
- Tests: `privacyContent.test.ts` (16) failed first (module missing), then passed; `e2e/privacy.spec.ts` (12) had 10 failing before the
  page existed (the other 2 are screen sizes that pass on any page), then all 12 passed; the page was also added to the contrast audit
  in both themes. Unit suite: 2,591 tests in 198 files; 279 browser tests are listed. Prettier, typecheck and lint are clean.
- Known issues: (1) **Google is still in Testing mode**: the page only exists so that **Publish app** can be pressed (Branding: home
  page `https://make-it-mocha.vercel.app`, privacy link `.../privacy`); not tried yet, and Google may not accept `vercel.app` as an
  authorised domain (then a domain of your own is needed). (2) The page describes today's code: when something new is kept or sent,
  change the words and the date in `privacyContent.ts` (the unit test only checks the words that are there). (3) It is a plain-words
  policy checked against the code, not legal advice. (4) Under load, `accounts.spec.ts` role tests, one contrast scene
  ("my boards, signed in, with a board") and a landing size check timed out once and passed alone or on retry, and one MCP unit test
  (`updateNode`) failed once in a busy full run and passed alone; the same load sensitivity as before.
