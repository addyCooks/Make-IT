# Putting REA on the internet

REA is three pieces, and each one goes to a different place:

| Piece                                   | Where it runs | What it needs                                                       |
| --------------------------------------- | ------------- | ------------------------------------------------------------------- |
| The website (Next.js)                   | **Vercel**    | The sync server's address, Supabase's public settings, the Groq key |
| The sync server (real-time sharing)     | **Render**    | The website's address, Supabase's secret ("service role") key       |
| Accounts, saved boards, past interviews | **Supabase**  | Two SQL files run once, and a GitHub / Google login switched on     |

You can skip Supabase and the sync server at the start: the website alone gives you the whiteboard, branches, diagram
to code and (with a Groq key) the practice interview. Quick rooms need the sync server. Sign-in and saved boards need
Supabase. Do the steps **in this order**, because each step gives you an address the next one needs.

> I could not do any of these steps for you: they need your own accounts. Everything below is tried on paper only.
> The things that _were_ tried are: `npm run build` works, and the sync server, the Supabase rules and the
> interview routes are tested against pretend versions of the services (`dev-backend/`).

## What has been done so far

The website part (step 3) has been deployed to Vercel from this repository: https://make-it-mocha.vercel.app. The two
things that went wrong on the very first try are fixed in the repository (an old `@types/node` stopped `npm install`, and
`vercel.json` tells Vercel that this is a Next.js project), so a fresh deploy from GitHub works. Steps 1, 2 and 4
(Supabase, Render, and telling the pieces about each other) are still to do, and until they are, Share, sign-in and the AI
interviewer do not work on the live site.

## 0. Before you start

- The code is in a GitHub repository (Vercel and Render both read from it). Make sure you have **committed and pushed**
  everything. `.env.local` is never pushed (it is ignored); that is on purpose, since it holds your secrets.
- Accounts (all have a free plan): [github.com](https://github.com), [vercel.com](https://vercel.com),
  [render.com](https://render.com), [supabase.com](https://supabase.com), [console.groq.com](https://console.groq.com).
- A secret is anything in `.env.example` that has no `NEXT_PUBLIC_` in front of it, plus the Supabase **service role**
  key. Secrets are typed only into the dashboards below, never into a file in the repository, never into a chat.

## 1. Supabase (accounts and saved boards)

Skip this whole step if you do not want sign-in yet. Then leave the two `NEXT_PUBLIC_SUPABASE_...` settings empty on
Vercel; the app hides its sign-in buttons when they are empty.

1. At supabase.com choose **New project**. Pick a region near you and write the database password down somewhere safe.
2. Open **SQL editor > New query**. Paste the whole of `supabase/migrations/0001_boards.sql` and press **Run**.
   Then do the same with `supabase/migrations/0002_interviews.sql`. (Always in that order: the second file uses a table
   the first one makes.) Both files switch on "row level security", which is what stops one person from reading
   another person's boards.
3. **Authentication > Providers**: switch on **GitHub** and/or **Google**. For each one you make an "OAuth app" at the
   provider and paste its client id and secret into Supabase. The provider asks for a callback address; Supabase shows
   it: `https://<your-project>.supabase.co/auth/v1/callback`.
4. **Project settings > API**: copy three things for later:
   - the **Project URL** (goes to Vercel as `NEXT_PUBLIC_SUPABASE_URL` and to Render as `SUPABASE_URL`),
   - the **anon public** key (goes to Vercel as `NEXT_PUBLIC_SUPABASE_ANON_KEY`),
   - the **service_role** key (goes **only** to Render as `SUPABASE_SERVICE_ROLE_KEY`; it can do anything in the
     database, so it never goes into the website's settings).
5. **Authentication > URL configuration** comes after step 3 below, when you know the website's address.

## 2. Render (the sync server)

The repository has a ready file, `render.yaml`, that describes the service.

1. At render.com choose **New > Blueprint**, connect GitHub and pick this repository. Render reads `render.yaml`
   and shows one web service, `rea-sync-server`. It builds with `npm ci --workspace=server` and starts with
   `node server/index.js`; the health check is `/health`.
2. Render now asks for the values marked `sync: false` in the file. Fill them in:
   - `ALLOWED_ORIGINS`: the website's address. You do not know it yet: type a temporary `https://example.com`, and
     come back in step 4 to change it.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: from Supabase step 4. Leave both empty to run without saved boards.
3. Press **Apply**. When the deploy is "Live", open `https://<your-service>.onrender.com/health`. It must say `ok`.
4. Write down the address, but with `wss://` instead of `https://`: `wss://<your-service>.onrender.com`.

The free plan puts the server to sleep when nobody uses it, so the first Share after a pause takes about half a
minute. The board keeps working while it wakes up and syncs when it is ready.

## 3. Vercel (the website)

1. At vercel.com choose **Add New > Project** and import the GitHub repository. The framework is found by itself
   (Next.js); leave the build settings alone. Leave the Node version at Vercel's default (the project needs Node 22 or newer).
2. Before you press **Deploy**, open **Environment Variables** and add these (all environments):

   | Name                            | Value                                                             | Needed for                      |
   | ------------------------------- | ----------------------------------------------------------------- | ------------------------------- |
   | `NEXT_PUBLIC_SYNC_URL`          | `wss://<your-service>.onrender.com` (step 2.4)                    | Share, rooms, saved boards live |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Project URL (Supabase step 4)                                     | Sign-in, saved boards           |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the anon public key (Supabase step 4)                             | Sign-in, saved boards           |
   | `GROQ_API_KEY`                  | your key from console.groq.com                                    | The AI interviewer              |
   | `INTERVIEW_REQUIRE_SIGN_IN`     | leave empty (a production site then requires sign-in, on purpose) | Protects your Groq credit       |

   The three `NEXT_PUBLIC_` values are copied into the page when it is **built**: if you change one later, you must
   **redeploy** for it to count. `GROQ_API_KEY` is read only by the server, so the browser never sees it.
   Optional: `GROQ_MODEL`, `INTERVIEW_ASKS_PER_HOUR`, `INTERVIEW_SCORES_PER_HOUR` (see `.env.example`).

3. Press **Deploy**. When it is done, Vercel shows the website's address, for example `https://rea.vercel.app`.
   Open `/board` on it: the whiteboard must load and let you draw.

## 4. Tell the pieces about each other

Now you know every address, so close the loops:

1. **Render**: change `ALLOWED_ORIGINS` to the website's address (no slash at the end, for example
   `https://rea.vercel.app`; several websites: separate with commas). Render redeploys by itself.
   Without this any website could use your sync server.
2. **Supabase > Authentication > URL configuration**: set **Site URL** to the website's address and add the
   **Redirect URL** `https://<your-website>/auth/callback`. (For working on your own computer also add
   `http://localhost:3000/auth/callback`.)
3. If you gave the website a custom domain later, repeat 1 and 2 with the new address.

## 5. Check that it all works (five minutes)

1. Open `https://<your-website>/board` and draw something. Reload: it is still there.
2. Press **Share**, open the copied link in a private window, draw in one window and watch it appear in the other.
   (If nothing connects: `ALLOWED_ORIGINS` on Render is wrong, or `NEXT_PUBLIC_SYNC_URL` is not `wss://...`.)
3. **Sign in** and open **My boards**, make a board, invite a second account as **Viewer** and check that they cannot
   draw.
4. Open the interview button, start a practice interview, press **Ask interviewer**. (Signed out it asks you to sign
   in. If it says the AI is not set up, `GROQ_API_KEY` is missing on Vercel; its message mentions `.env.local`, which only applies on your own computer.)
5. On a phone: open the same address, draw with one finger, pinch to zoom.

## When something goes wrong

| What you see                                                       | Most likely reason                                                                                                         |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| The connection badge never says connected, or Share never connects | `NEXT_PUBLIC_SYNC_URL` missing or `ws://` instead of `wss://`; or `ALLOWED_ORIGINS` does not match the site                |
| Sign-in buttons are missing                                        | The two Supabase settings are empty on Vercel, or you did not redeploy after setting them                                  |
| Sign-in returns to the home page with an error                     | The Redirect URL in Supabase does not match the site's address exactly                                                     |
| A saved board will not open                                        | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` missing on Render, or the SQL files were not run                              |
| The interviewer says the AI is not set up                          | `GROQ_API_KEY` missing on Vercel (redeploy after adding)                                                                   |
| The interviewer asks you to sign in                                | A public site requires it; set `INTERVIEW_REQUIRE_SIGN_IN=false` only if you accept that anyone can spend your Groq credit |
| First connection after a quiet hour is slow                        | The free Render plan was asleep; wait half a minute                                                                        |

## Costs and limits (free plans)

- Vercel, Render, Supabase and Groq each have a free plan that is enough to show the project. Free plans change;
  read their pricing pages before you rely on one.
- Groq's free plan has its own rate limit. The app also limits each visitor (`INTERVIEW_ASKS_PER_HOUR`,
  `INTERVIEW_SCORES_PER_HOUR`), kept in the server's memory, so it starts again after a restart.
- Paid plans for the interviewer (a better model for subscribers) are not built; see `docs/interview.md`.
