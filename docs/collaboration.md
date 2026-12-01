# Collaboration (Phase 7)

Several people can draw on one board at the same time. This page says how it works, how to run it,
how to put the server on Render, and what it does not do yet.

## How it works, in plain words

- **A room is a link.** Press **Share** and the board you are looking at becomes a room: its drawing so
  far is shared, the link is copied, and the address of the page becomes `/board?room=<long random name>`.
  Anybody who has the link can join and draw. (There are no accounts or permissions until Phase 8, so
  the long random name _is_ the key. Do not post it anywhere public.)
- **The board is stored in a Yjs document.** Yjs is a library that lets several copies of a document be
  changed at the same time, including without a connection, and always end up the same everywhere
  without anybody "winning" by accident. Every shape is a small map of its fields, so one person moving a
  shape and another colouring it both keep their change; two people moving it at once end on the same
  position (the later change wins, the same for everybody). The stacking order is a separate list of ids.
- **The server only passes things on.** `server/` is a small WebSocket server. It does not understand
  shapes and does not save anything. Everybody also keeps a copy of the room in their own browser
  (IndexedDB), and hands it back when they connect. So work done offline is kept and is shared when the
  network returns, and a room the server forgot (nobody was in it for a while) comes back with the first
  person who returns.
- **Undo is yours.** Undo and redo only take back your own steps, so what the others did in between stays.
  What was on the board when the room started (or when you joined) is nobody's step: it cannot be undone.
- **Who is here.** Coloured circles top right (click yours to change your name), pointers with names on the
  board, and a badge: Connected, Connecting, Reconnecting or Offline. Offline means the browser reports no
  network; the board stays usable and everything is sent when it is back.
- **Your own board is left alone.** A room never overwrites the board that is only yours: autosave is off
  while you are in a room, and **Leave** brings your own board back.

## Run it on your computer

```
npm install          # installs the app and the server (the server is an npm workspace)
npm run server       # the sync server, on ws://localhost:1234
npm run dev          # the app, on http://localhost:3000
```

Press Share, then open the copied link in a second browser or a private window (two tabs of the same
browser also work). The app finds the server through `NEXT_PUBLIC_SYNC_URL` (see `.env.example`; the
default is `ws://localhost:1234`). The Playwright tests start their own server on port 4455.

## Put the server on Render

`render.yaml` in the root of the repository describes the service (a "blueprint").

1. In Render choose **New > Blueprint** and pick this repository. It builds only the server
   (`npm install --workspace=server --omit=dev`; `npm ci` fails on Render, see `docs/deploy.md`) and starts
   `node server/index.js`. The health check is `/health`.
2. Set **`ALLOWED_ORIGINS`** in the Render dashboard to the address of the website, for example
   `https://rea.vercel.app` (several: separate them with commas). Only those sites can connect.
   Without it any website can use your server.
3. In the website's settings on Vercel set **`NEXT_PUBLIC_SYNC_URL`** to the Render address with `wss://`, for
   example `wss://rea-sync-server.onrender.com`, and deploy again (the value is built into the page).

Other settings: `IDLE_ROOM_MINUTES` (how long a room that nobody is in is kept in memory, default 30 on
Render), `PORT`, `HOST`. The free Render plan puts the service to sleep when idle, so the first
connection after a pause takes a while; the board keeps working meanwhile and syncs when the server wakes.

## The server's rules (server/createServer.js)

- A room name is 8 to 64 letters, digits, `-` or `_` (the app makes 22 characters from 128 random bits).
  Anything else is refused.
- With `ALLOWED_ORIGINS` set, a connection from any other website is refused.
- At most 100 people per room and 16 MB per message; a connection that sends something that is not the
  protocol is dropped.
- Rooms nobody is in are forgotten after `IDLE_ROOM_MINUTES`; dead connections are found by a ping every 30 s.

## Known limits

- **Anyone with the link can edit.** No view-only links and no accounts until Phase 8.
- **The server keeps nothing.** If every person's browser copy is lost (cleared site data on all of
  them) and the server restarts, the room is empty. Saved boards per account come with Phase 8.
- **Deleted shapes stay in the document** (hidden), so the file only grows. Undoing the drawing of a shape
  removes it completely.
- **Big boards:** a rough timing in Node (not a benchmark, not measured in a browser): writing one changed shape of
  5,000 into the document takes about 1.6 ms, adding 5,000 shapes about 0.2 s, and the whole 5,000-shape
  board is about 2.8 MB as a Yjs update. A new person joining a very big room downloads all of that once.
- **Two people dragging the same shape** end on one position, but while both drag, each sees the shape jump
  between the two. That is how last-writer-wins looks.
- Cursors and names are not checked for who they belong to: names are cleaned (control characters removed,
  24 letters at most) but one person can call themselves anything.
- The personal board and a room are separate: Share does not move your personal board into the room, it
  copies it. Changes made in the room do not come back to your personal board.
- Touch cursors are not shown (touch has no hover), and a person who joins by a link does not see what the
  others currently have selected.
