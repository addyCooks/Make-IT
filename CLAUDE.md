# Make IT — project rules

## What we are building

A hand-drawn style whiteboard (like Excalidraw) for developers, plus three features Excalidraw does not have:

1. AI system-design interview mode
2. Diagram to code (ER diagram -> SQL/Prisma, component tree -> folder structure)
3. Git-style board branching (fork, diff, merge)

## Golden rule: original code only

- Excalidraw is open source (MIT). We may STUDY its behaviour, UX and docs to understand how things should work.
- We do NOT copy, fork or paste Excalidraw source code. Every file in this repo is written fresh.
- Using libraries Excalidraw also uses (rough.js, perfect-freehand) is fine.
- Do not use the Excalidraw name or logo in the UI. The README says "Inspired by Excalidraw".

## Stack

- Next.js (App Router) + React + TypeScript (strict mode)
- Zustand for UI state
- HTML Canvas 2D for rendering, rough.js for hand-drawn shapes, perfect-freehand for pen strokes
- Yjs + y-websocket for real-time collaboration, y-indexeddb for offline
- Supabase for auth, saved boards, roles and branches
- Groq API (server-side route only) for the AI interviewer, behind a small provider interface in `src/lib/ai` so a paid Claude tier can be added later
- Tailwind CSS for UI chrome (toolbar, panels)
- Vitest for unit tests, Playwright for end-to-end tests
- Deploy: frontend on Vercel, websocket server on Render

## Architecture rules

- The scene (list of elements) is plain serialisable data. Rendering is a pure function of scene + viewport.
- Every element has: id, type, x, y, width, height, angle, style fields, version, isDeleted, groupIds.
- Keep geometry/math in pure functions under src/lib/geometry with unit tests.
- No component file over ~250 lines. Split instead.
- Secrets live in .env.local only. Never commit keys. Keep .env.example updated.

## Testing and commit rules (MUST follow)

- Every commit is test-driven with a RED -> GREEN cycle:
  1. Write the test first and run it. Show that it FAILS (RED).
  2. Write the code. Run the test again. Show that it PASSES (GREEN).
  3. Put a short "RED: ... / GREEN: ..." note in the commit body.
- Never add a "Co-Authored-By: Claude" (or any Claude Code co-author) line to commits.
- Small commits, one logical change each, conventional style: feat:, fix:, test:, refactor:, docs:, chore:.
- Run lint, typecheck and all tests before every commit. Do not commit if anything fails.

## Working rules

- Start every session by reading CLAUDE.md and docs/PROGRESS.md.
- Work only on the current phase. Do not start the next phase.
- At the end of a phase: tick it in docs/PROGRESS.md, write 3-5 lines of notes there (what was built, known issues), and stop.
- If something is unclear, ask me instead of guessing.
- Explain decisions in plain, simple language.
