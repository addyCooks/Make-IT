# Accounts, saved boards and roles (Phase 8)

People can sign in with GitHub or Google, keep boards in their account, and share a board with other people
who each get a role. Everything here is **optional**: without a Supabase project the app works as before
(a personal board on your computer, and quick rooms from a link).

## What you get

- **Sign in** with GitHub or Google (Supabase login). Pages: `/boards` (the dashboard), `/boards/<id>` (a saved
  board), `/join/<secret>` (an invite link) and `/auth/callback` (where the login provider sends you back).
- **The dashboard** lists your boards with a small picture, the name, your role, and when the drawing was
  last changed. You can make a board, rename it in place and delete it (it asks first).
- **Saving.** A saved board lives in your account: what is drawn is saved by the sync server a moment after
  every change, and opening the board later (on any computer) brings it back. "Save to my boards" on a personal
  board or a quick room turns what is on screen into a new saved board.
- **Roles**, per board:

  | Role   | Can do                                                                       |
  | ------ | ---------------------------------------------------------------------------- |
  | owner  | everything: draw, rename, delete, invite people, change roles, remove people |
  | editor | draw, and make the picture the dashboard shows; can leave the board          |
  | viewer | look and move around (zoom, pan, select), nothing else; can leave the board  |

- **Invites.** The owner makes an invite link with a role ("view only" or "edit"), valid for 7 days. Whoever opens
  it and signs in joins the board with that role. The owner can switch a link off, change a person between
  editor and viewer, or remove them (the change reaches their open screen within a minute).

## How the rules are enforced (not just in the screens)

The same table of who may do what is written in three places, and the first two are the ones that count:

1. **The database** (`supabase/migrations/0001_boards.sql`): row level security and column permissions. A browser
   that talks to the database directly gets the same answers as the app. Highlights: only the owner renames,
   deletes, invites, changes roles and removes people; nobody can become an owner; the owner can not leave; people
   join only through an invite; invite secrets are stored only as a SHA-256 fingerprint; and **the saved drawing
   (`boards.state`) can not be read or written by a browser at all**.
2. **The sync server** (`server/`): a board's room is named `board-<id>`. The server checks the person's login
   with Supabase and their role on the board before it lets them in (no login: 401, not on the board: 403, saved
   boards not set up: 503). A viewer's changes are dropped (so they are neither passed on nor saved). It checks
   everybody's role again every minute: a removed person is disconnected, a changed role applies at once. It loads
   the board when the first person arrives (if that fails nobody gets in, so an empty board is never saved over the
   real one), saves it a moment after changes and when the room empties or the server stops. It uses Supabase's
   service role key for that, and that key lives only in the server's environment.
3. **The screens** (`src/lib/boards/permissions.ts`, the stores): only offer what is allowed. A viewer gets only the
   selection and hand tools, and the scene store ignores every change they try to make, so nothing alters even on
   their own screen.

The database rules are tested against a real Postgres (PGlite) in `supabase/rls.test.ts`, the server rules with real
clients in `server/boards.test.ts`, and "a viewer can not edit" end to end in `e2e/accounts.spec.ts`, including a
viewer who talks to the server without the screen.

## Set up your own Supabase project

You do this once; I could not do it for you.

1. Make a project at supabase.com. In **SQL editor**, run the file `supabase/migrations/0001_boards.sql`, then `0002_interviews.sql` (practice interviews) and, only if you want the
   connector, `0003_connector_limits.sql` ([docs/connector.md](connector.md)) (or use
   the Supabase CLI: `supabase link`, `supabase db push`).
2. **Authentication > Providers**: switch on **GitHub** and **Google**. For each you make an "OAuth app" at the provider
   and paste its client id and secret into Supabase; the provider asks for a callback address, which is
   `https://<your-project>.supabase.co/auth/v1/callback` (Supabase shows it). The sign-in page only shows the providers that are
   switched on, so a provider you skip has no button; step by step for Google: [docs/deploy.md](deploy.md), step 1.3.
3. **Authentication > URL configuration**: set the **Site URL** to your website and add these **Redirect URLs**:
   `https://<your-website>/auth/callback` and, for development, `http://localhost:3000/auth/callback`.
4. **The website** (`.env.local` on your computer, and Environment Variables on Vercel): `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` from **Project settings > API** (the public "anon" key is safe in the browser).
   Keep `NEXT_PUBLIC_SYNC_URL` pointing at the sync server.
5. **The sync server** (Render, see `docs/collaboration.md`): add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   (the **service_role** key from the same page), and set `ALLOWED_ORIGINS` to your website. **Never put the service
   role key in the website's settings or in `.env.local`**: it can do anything in the database.

## Try it without a Supabase project

`dev-backend/` is a pretend Supabase for development (the same one the end-to-end tests use). It follows the same
rules and has a pretend GitHub / Google page where you type a name:

```
npm run dev:backend      # the pretend Supabase on http://localhost:54399
```

Put this in `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399
NEXT_PUBLIC_SUPABASE_ANON_KEY=fake-anon-key
```

and start the sync server with `SUPABASE_URL=http://localhost:54399 SUPABASE_SERVICE_ROLE_KEY=fake-service-key npm run server`
(in PowerShell: `$env:SUPABASE_URL="http://localhost:54399"; $env:SUPABASE_SERVICE_ROLE_KEY="fake-service-key"; npm run server`).
It keeps everything in memory (a restart forgets it) and is **not a security boundary**: never use it for real people.

## Known limits

- **Not tried against a real Supabase project or the real GitHub / Google sign-in.** Everything is tested against the
  SQL in a real Postgres, against a pretend Supabase over HTTP, and with a pretend sign-in page that follows the
  real PKCE flow. The first real login may need settings fixed (redirect addresses in particular).
- **A login is sent in the address of the connection** (`?token=`), as WebSocket connections can not carry a header
  from a browser. Use `wss://` (the hosts do), and know that a login is valid for about an hour and is only
  checked when the connection is made; the roles are checked again every minute.
- A board has **one owner** and the owner can not be changed or transfer the board. Deleting a board while people
  have it open disconnects them within a minute.
- Roles reach an open screen after up to 15 seconds (the screen asks again) and the sync server after up to a minute.
- Invite links work for 7 days and any number of people; there is no per-person invite and no email invitation.
- Every editor's browser makes the board's picture after changes, so several editors repeat the work.
- Names and pictures come from the login provider; there is no screen to change them (in a board you can still change
  the name the others see).
- The quick rooms from Phase 7 are unchanged: anyone with the link can edit, no roles.
