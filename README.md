# Make IT

**A hand-drawn whiteboard for developers** — with three things an ordinary whiteboard does not do:

1. **Practice a system design interview.** Pick a topic ("Design WhatsApp"), draw your design while a clock runs, and an
   AI interviewer asks about _what is on your board_. At the end you get a score and what to improve.
2. **Turn a diagram into code.** Draw an ER diagram and get SQL and a Prisma schema as you draw; draw a component tree
   and get a folder structure you can download as a zip.
3. **Branch your board like code.** Fork the board, try an idea, compare the two versions shape by shape, and merge it
   back (with conflicts you resolve by hand).

> Inspired by Excalidraw. Make IT studies how Excalidraw behaves, but every line of code in this repository was written
> fresh; no Excalidraw source code is used, and its name and logo are not in the app.

|               |                                                                                                                                                                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Live site** | https://make-it-mocha.vercel.app — the whole app: drawing, branches, diagram to code, sign-in with GitHub, saved boards, Share, and the AI interviewer ([how it was deployed](docs/deploy.md)). On the free plans the first Share after a quiet hour takes about half a minute |
| **Source**    | https://github.com/addyCooks/Make-IT                                                                                                                                                                                                                                           |
| **Tests**     | 2,591 unit tests and 279 end-to-end tests (see [Tests](#tests))                                                                                                                                                                                                                |

![A practice interview: topic, clock, the interviewer's question about the drawing, and the score](public/landing/interview.gif)

## What it does

**The whiteboard**

- Hand-drawn rectangles, diamonds, ellipses, lines, arrows, pen strokes and text (rough.js and perfect-freehand), in a soft
  look with random pastel colours for new shapes, and **sticky notes**: coloured, slightly tilted, with words that shrink to fit.
- Arrows that stay stuck to the shapes they join. Select, move, resize, rotate, group, layers, copy and paste.
- Undo and redo, a style panel (colour, fill, stroke, roughness, fonts), light and dark theme, and gentle motion (shapes and
  notes pop in, panels slide, the theme fades) that switches itself off for anyone who asks their device for less motion.
- An infinite canvas with pan and zoom. It stays at 60 frames per second with 5,000 shapes ([numbers below](#performance)).
- Saves in the browser by itself. Export to PNG, SVG or a `.makeit` file; open a `.makeit` file again (older `.rea` files still open).

**Together**

- Share a link and draw on the same board in real time, with everybody's cursor and name (Yjs over a small WebSocket server).
- Works offline and catches up when the connection comes back.
- Sign in (GitHub or Google through Supabase), keep saved boards, and give people the role of owner, editor or viewer.
  A viewer really cannot change the board: the server and the database refuse it, not only the screen.

**The three standout features**

|                                            | What it does                                                                                                                                      | Notes                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [AI interviewer](docs/interview.md)        | Topics or your own, 30 / 45 / 60 minutes, questions about the board, a chat, a score in four areas, saved interviews per account                  | Uses a free Groq key; a paid "better interviewer" is not built |
| [Diagram to code](docs/diagram-to-code.md) | ER diagram → SQL and Prisma, with foreign keys from arrows; component tree → folders and files, zip download; tells you what it could not convert | Runs in the browser, no AI                                     |
| [Branching](docs/branching.md)             | Fork, switch, rename, delete, compare two branches, merge with conflict choices, snapshots                                                        | For the board that lives in your browser                       |

**For AI agents**

- The **[connector](docs/connector.md)** lets Claude and coding agents draw on **your saved boards** after you sign in with
  your Make IT account: add one web address, sign in, say Allow, and nothing is installed. The agent describes nodes and
  arrows (never coordinates); the layout is automatic. Ten tools: list your boards, create one, describe it, add nodes, add
  arrows, change or remove a node, get an SVG, turn an ER diagram or component tree into code, and compare two boards. The
  database itself stops the app from deleting boards, inviting people or touching your interviews.
- A **[local MCP server](docs/mcp.md)** does the same for `.makeit` files in a folder on your computer (no account, no network).

**For everybody**

- Phone, tablet, laptop and big monitor: draw with a finger, pan with the hand tool or two fingers, pinch to zoom, big
  buttons. The board fits phones down to 320 px wide (the toolbar folds into two rows on narrow ones), and a test opens it
  at 11 screen sizes, upright and on their side, checking that every panel, menu and dialog is on the screen and nothing
  covers the drawing tools.
- The landing page shows everything above, including the connector (its address, the three steps to add it, and the ten tools).
- A [privacy page](https://make-it-mocha.vercel.app/privacy) in plain words: what is kept, what the AI is sent, who else handles it,
  how to delete it. No ads, no analytics, no tracking cookies. A test checks that its words match what the code does.
- Keyboard: every tool has a key, press **?** for the list of shortcuts, menus work with the arrow keys, dialogs keep
  the Tab key inside, panels close with Escape. Every button has a name for screen readers, and a test checks that all the
  visible text is readable (WCAG contrast) on the main screens in both themes.

## Tech stack

| Part              | What                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| Website           | Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4                              |
| Drawing           | HTML Canvas 2D, rough.js (hand-drawn shapes), perfect-freehand (pen strokes)                        |
| Loading animation | lottie-web (light build) plays `public/loader.json` wherever the app waits for something            |
| State             | Zustand for the UI, plain data for the scene                                                        |
| Real time         | Yjs and a small Node WebSocket server (`server/`)                                                   |
| Accounts and data | Supabase: login, Postgres with row level security                                                   |
| AI                | Groq (server side only; the key never reaches the browser)                                          |
| AI agents         | MCP on the official SDK: a hosted connector (`/mcp`, Supabase sign-in) and a local one (`src/mcp/`) |
| Tests             | Vitest (unit), Playwright (end to end), PGlite (a real Postgres in memory for the SQL rules)        |
| Hosting           | Vercel (website), Render (sync server), Supabase                                                    |

## How it fits together

```mermaid
flowchart LR
  subgraph Browser
    UI["Toolbar, panels, dialogs<br/>(React, Tailwind)"] --> Scene[("Scene: plain element data<br/>(Zustand stores)")]
    Scene --> Render["render(scene, viewport)<br/>Canvas 2D, rough.js"]
    Scene --> Local[("IndexedDB<br/>this browser's board + branches")]
    Scene <--> Yjs["Yjs document"]
    Scene --> Code["Diagram to code<br/>(pure functions)"]
  end
  Yjs <-->|WebSocket| Sync["Sync server<br/>Node + ws + Yjs<br/>(Render)"]
  Sync -->|saves and loads boards| DB[("Supabase<br/>Postgres, login,<br/>row level security")]
  UI -->|sign in, boards,<br/>saved interviews| DB
  UI -->|question / score| Routes["Next.js routes<br/>(Vercel)"]
  Routes -->|who is asking?| DB
  Routes --> Groq["Groq AI"]
```

Three rules keep it simple (the long version is [docs/architecture.md](docs/architecture.md)):

1. **The scene is plain data** — a list of elements. No classes and no canvas objects inside it, which is what makes
   saving, undo, sharing, branching and diagram-to-code easy.
2. **Drawing is a pure function** of the scene and the viewport.
3. **The UI state is separate** from the scene.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. That is the whole whiteboard, with branches and diagram to code.

The extra parts are optional:

| You want                   | Do this                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Share links and live rooms | In a second terminal: `npm run server` (it listens on port 1234, which `.env.example` already points at)                                                                                                                                   |
| Sign-in and saved boards   | Copy `.env.example` to `.env.local`. Either fill in a real Supabase project ([docs/accounts.md](docs/accounts.md)) or try a pretend one with `npm run dev:backend`                                                                         |
| An AI agent that draws     | Your saved boards, nothing to install: add the connector at `https://<your site>/mcp` ([docs/connector.md](docs/connector.md), including the one-time setup in Supabase). Files in a folder: the local server ([docs/mcp.md](docs/mcp.md)) |
| The AI interviewer         | Get a free key at [console.groq.com](https://console.groq.com) and put it in `.env.local` as `GROQ_API_KEY`. Without a key the interview says the AI is not set up                                                                         |

`.env.local` is never committed. Everything that can be set is explained in `.env.example`.

## Tests

```bash
npm run lint && npm run typecheck && npm test && npm run format:check   # the checks every commit passes
npm run test:e2e                                                         # the end-to-end tests
```

On 4 December 2026 the unit suite was run in full after the privacy page. The browser suite was run in full just before it; after it, the privacy page's own tests and its neighbours (home, sign-in, colour contrast, screen sizes) were run:

- **2,591 unit tests** in 198 files (Vitest), including the SQL security rules run against a real Postgres, and an
  end-to-end test of the MCP server that starts it over stdio and calls the tools like a real client.
- **279 end-to-end tests** (Playwright, a real browser): drawing, selecting, undo, saving, sharing between two
  browsers, roles, branches, diagram to code, the interview, sticky notes, phone layouts, touch, keyboard and screen-reader
  checks, colour contrast, motion (and reduced motion), the landing page, the privacy page, and the board and landing page at 11 screen
  sizes. A few heavy ones (two browsers and the pretend servers at once, mostly the role tests in `e2e/accounts.spec.ts`)
  sometimes take over their 30 seconds and need their one automatic retry when the computer is busy; they do the same on
  the code from before these changes.
- The end-to-end tests talk to _pretend_ copies of Supabase and Groq (`dev-backend/`), so they never touch a real
  account and never spend AI credit.

Every change in this repository was made test first (a failing test, then the code); the commit messages say what
failed and what passed.

## Performance

Measured in headless Chromium with a software renderer, before and after the Phase 6 work (the raw runs and the
method are in [docs/performance.md](docs/performance.md); `npm run bench` repeats them):

| Scenario                    | Shapes | FPS before | FPS after |
| --------------------------- | ------ | ---------- | --------- |
| Pan at 100%                 | 1,000  | 59.3       | 60.0      |
| Pan at 100%                 | 5,000  | 39.5       | 60.0      |
| Zoom in and out             | 1,000  | 60.0       | 60.0      |
| Zoom in and out             | 5,000  | 38.3       | 60.0      |
| Pan with everything in view | 1,000  | 50.0       | 50.8      |
| Pan with everything in view | 5,000  | 15.0       | 20.9      |

The last two rows are the honest weak spot: when every one of 5,000 shapes is on screen at once nothing can be
skipped, and it is still slow.

## Deploying

Frontend on Vercel, the sync server on Render, accounts on Supabase — step by step in
[docs/deploy.md](docs/deploy.md).

## The docs

| File                                               | What is in it                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)       | How the code is organised and why                                            |
| [docs/PROGRESS.md](docs/PROGRESS.md)               | The phases, what each one built, and the known issues                        |
| [docs/deploy.md](docs/deploy.md)                   | Putting it on the internet                                                   |
| [docs/collaboration.md](docs/collaboration.md)     | The sync server and live rooms                                               |
| [docs/accounts.md](docs/accounts.md)               | Supabase, roles and what the database refuses                                |
| [docs/branching.md](docs/branching.md)             | Branches, compare and merge                                                  |
| [docs/diagram-to-code.md](docs/diagram-to-code.md) | How to draw tables and components so they convert                            |
| [docs/interview.md](docs/interview.md)             | The AI interviewer, its limits and the Groq setup                            |
| [docs/connector.md](docs/connector.md)             | The connector: sign in with your account, the ten tools, the setup, security |
| [docs/mcp.md](docs/mcp.md)                         | The local MCP server: install, the nine tools, limits, security              |
| [docs/performance.md](docs/performance.md)         | The speed numbers                                                            |
| [docs/brand.md](docs/brand.md)                     | The Make IT logo, its files and how to rebuild them                          |
| [docs/design.md](docs/design.md)                   | The look: colours, corners, shadows, notes and motion                        |

## Pictures

The animations come from `npm run media:capture` and `python scripts/media/make_gifs.py` (they need Pillow). They
are taken from the app running against the same pretend services as the tests, so the interviewer's wording in them
is the stand-in's, not a real AI's.

## Known gaps

- The whole app is live: Vercel (the website), Supabase (sign-in, saved boards, saved interviews), Render (Share and
  saved drawings) and Groq (the interviewer). On 1 December 2026 each was tried by hand in a real browser: signing in
  with GitHub, a saved board that kept its drawing after a reload, Share, and a practice interview that was scored and
  saved. Not tried: a real phone (the touch tests use a desktop browser that sends real touch events), Google sign-in
  (the button is shown, but Google is not set up), inviting a second account, and a real screen reader.
- The paid "better interviewer" (a stronger AI for subscribers) is not built.
- The connector was tried for real on 3 December 2026 with Claude Code (sign-in, listing boards, and the check that the
  database limits apply to the app's login). Not tried: the Claude app, a second account, and a tool that changes a board
  ([docs/connector.md](docs/connector.md)). It has no live-room cursor, no branch tools, and no screen to remove an app's
  access yet.
- No licence has been chosen yet.
- The full list of known issues is in [docs/PROGRESS.md](docs/PROGRESS.md).

## Inspired by Excalidraw

Make IT exists because [Excalidraw](https://excalidraw.com) showed how good a hand-drawn whiteboard can feel. This is an
independent project with its own code.
