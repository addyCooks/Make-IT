# Putting Make IT on the internet

Make IT is three pieces, and each one goes to a different place:

| Piece                                   | Where it runs | What it needs                                                       |
| --------------------------------------- | ------------- | ------------------------------------------------------------------- |
| The website (Next.js)                   | **Vercel**    | The sync server's address, Supabase's public settings, the Groq key |
| The sync server (real-time sharing)     | **Render**    | The website's address, Supabase's secret ("service role") key       |
| Accounts, saved boards, past interviews | **Supabase**  | Two SQL files run once, and a GitHub / Google login switched on     |

You can skip Supabase and the sync server at the start: the website alone gives you the whiteboard, branches, diagram
to code and (with a Groq key) the practice interview. Quick rooms need the sync server. Sign-in and saved boards need
Supabase. Do the steps **in this order**, because each step gives you an address the next one needs.

> These steps need your own accounts, so they were done by hand once, on 1 December 2026, for the live site below.
> Where a step went wrong on that first try, the fix is already written into the step and into "When something goes
> wrong". The code itself is also tested against pretend versions of the services (`dev-backend/`).

## What has been done so far

Everything below is deployed and was tried on the live site https://make-it-mocha.vercel.app:

- **Vercel** (the website): deployed from this repository. Two things went wrong on the very first try and are fixed in
  the repository (an old `@types/node` stopped `npm install`, and `vercel.json` tells Vercel that this is a Next.js
  project).
- **Supabase** (project "Make IT"): both SQL files run, GitHub sign-in switched on, the website's address and its
  `/auth/callback` added. Signing in with GitHub, making a board and a practice interview that saved itself all worked.
- **Render** (`rea-sync-server`, free plan, Singapore): Share connects, and a drawing on a saved board is stored in
  Supabase and is there after a reload. The first build failed because `npm ci` does not work on Render (see step 2).
- **Groq**: the key is on Vercel, and the interviewer asked a question and scored the interview.

- **Google sign-in** (set up on 4 December 2026): switched on in Supabase, and its button shows on the sign-in page and
  reaches Google's own sign-in page. The Google app is in "Testing" mode, so only the listed test users can sign in (see
  step 1.3). The website's privacy page (`/privacy`) is what Google asks for before the app can be published.

Not tried yet: a full Google login through to a saved board, inviting a second account, and a real phone.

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

1. At supabase.com choose **New project**. Pick a region near you and write the database password down somewhere safe
   (the app never needs it). A free account can have only **2 active free projects across all its organizations**: if
   the page says "Unable to create project under Free Plan organization", pause (do not delete) a project you do not
   use, under **Project Settings > General > Pause project**, and try again.
2. Open **SQL editor > New query**. Paste the whole of `supabase/migrations/0001_boards.sql` and press **Run**.
   Then do the same with `supabase/migrations/0002_interviews.sql`. (Always in that order: the second file uses a table
   the first one makes.) Both files switch on "row level security", which is what stops one person from reading
   another person's boards.
3. **Authentication > Sign In / Providers**: switch on **GitHub** and/or **Google**. For each one you make an "OAuth
   app" at the provider and paste its client id and secret into Supabase, then press **Save**. The provider asks for a
   callback address; Supabase shows it: `https://<your-project>.supabase.co/auth/v1/callback`. For GitHub: **Settings >
   Developer settings > OAuth Apps > New OAuth App**, the homepage is the website's address (step 3 below), the callback
   is the address above, then **Generate a new client secret** (it is shown only once). The sign-in page asks Supabase
   which providers are switched on and shows only those, so a provider you did not set up has no button (and nobody lands
   on an error page). Switch a provider on in Supabase and its button appears by itself, with no new deploy.
   For **Google**, in [console.cloud.google.com](https://console.cloud.google.com) (the secret is typed only into
   Supabase, never into a chat or a file):
   1. Make or pick a project, then **Google Auth Platform** (or **APIs & Services > OAuth consent screen**): app name
      "Make IT", your email as the support and developer contact, audience **External**. Make IT asks only for the basic
      scopes (email and profile), so Google does not need to verify it. While the app's status is "Testing" only the
      test users you list (**Audience > Test users > Add users**, up to 100) can sign in. **Publish app** (which lets
      everybody in) stays greyed out until **Branding** has a homepage address and a privacy policy address, so start in
      Testing and add yourself as a test user.
   2. **Clients > Create client**, type **Web application**. **Authorised JavaScript origins**: the website's address
      (`https://make-it-mocha.vercel.app`). **Authorised redirect URIs**: Supabase's callback address from above
      (`https://<your-project>.supabase.co/auth/v1/callback`). Create it, then copy the **client ID** and the **client
      secret**.
   3. In Supabase: **Authentication > Sign In / Providers > Google**, switch it on, paste the client ID and the client
      secret, **Save**. Then open the sign-in page: "Continue with Google" is there.
   4. To let everybody in, not only the test users (done in Google, nothing to change in the code): the website has a
      privacy page at `/privacy` (linked from the home page's footer and the sign-in card), so on **Branding** fill in
      **Application home page** (`https://make-it-mocha.vercel.app`) and **Application privacy policy link**
      (`https://make-it-mocha.vercel.app/privacy`), add `vercel.app` under **Authorised domains** if Google asks for the
      domain, **Save**, and then press **Publish app** on **Audience**. Only the basic scopes are used, so no review
      should be needed. Not tried yet: if Google refuses `vercel.app` as a domain, the fix is a domain of your own on
      Vercel. The privacy page's words are in `src/components/privacy/privacyContent.ts` (keep them true, and change
      their date, when the code starts to keep something new).
4. **Project Settings > API Keys**: copy three things for later:
   - the **Project URL** (goes to Vercel as `NEXT_PUBLIC_SUPABASE_URL` and to Render as `SUPABASE_URL`),
   - the **publishable key** (starts with `sb_publishable_`; goes to Vercel as `NEXT_PUBLIC_SUPABASE_ANON_KEY`; the
     older "anon" key under **Legacy API keys** works too, until Supabase retires it in early 2027),
   - the **secret key** (starts with `sb_secret_`; under **Secret keys**, press the eye to see it; goes **only** to
     Render as `SUPABASE_SERVICE_ROLE_KEY`; it can do anything in the database, so it never goes into the website's
     settings). Do not mix them up: the publishable key sits right above it and looks almost the same. If you prefer
     the older style, the `service_role` key under **Legacy API keys** should also work (not tried here).
5. **Authentication > URL configuration** comes after step 3 below, when you know the website's address.

## 2. Render (the sync server)

The repository has a ready file, `render.yaml`, that describes the service.

1. At render.com choose **New > Blueprint**, connect GitHub and pick this repository. Render reads `render.yaml`
   and shows one web service, `rea-sync-server`. It builds with
   `npm install --workspace=server --omit=dev --no-audit --no-fund` and starts with `node server/index.js`; the health
   check is `/health`. Use `npm install` here and not `npm ci`: on Render `npm ci` stopped with "`npm ci` can only
   install packages when your package.json and package-lock.json are in sync" (the lock file was made on Windows).
   (The live service was made by hand with exactly these settings, not through the Blueprint screen, so the Blueprint
   route is the one thing here that is still untried.)
2. Render now asks for the values marked `sync: false` in the file. Fill them in:
   - `ALLOWED_ORIGINS`: the website's address. You do not know it yet: type a temporary `https://example.com`, and
     come back in step 4 to change it.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: from Supabase step 4 (the **secret** key, `sb_secret_...`). Leave
     both empty to run without saved boards; Share still works then. When the log says `Saved boards are on (Supabase).`
     the two values were read.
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
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the publishable key (Supabase step 4)                             | Sign-in, saved boards           |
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

| What you see                                                                                                            | Most likely reason                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The connection badge never says connected, or Share never connects                                                      | `NEXT_PUBLIC_SYNC_URL` missing or `ws://` instead of `wss://`; or `ALLOWED_ORIGINS` does not match the site                |
| Sign-in buttons are missing                                                                                             | The two Supabase settings are empty on Vercel, or you did not redeploy after setting them                                  |
| Sign-in returns to the home page with an error                                                                          | The Redirect URL in Supabase does not match the site's address exactly                                                     |
| A saved board will not open                                                                                             | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` missing on Render, or the SQL files were not run                              |
| A saved board stays on "Connecting...", Render's log says `could not read the members (401)`                            | `SUPABASE_SERVICE_ROLE_KEY` on Render is not the **secret** key (`sb_secret_...`); paste it again, without spaces          |
| Render's build stops with "`npm ci` can only install packages when your package.json and package-lock.json are in sync" | The build command must be `npm install --workspace=server --omit=dev --no-audit --no-fund` (as in `render.yaml`)           |
| Supabase says "Unable to create project under Free Plan organization"                                                   | You already have 2 active free projects; pause one (Project Settings > General), see step 1                                |
| The interviewer says the AI is not set up                                                                               | `GROQ_API_KEY` missing on Vercel (redeploy after adding)                                                                   |
| The interviewer asks you to sign in                                                                                     | A public site requires it; set `INTERVIEW_REQUIRE_SIGN_IN=false` only if you accept that anyone can spend your Groq credit |
| First connection after a quiet hour is slow                                                                             | The free Render plan was asleep; wait half a minute                                                                        |

## The connector (optional)

To let Claude and coding agents draw on people's saved boards, follow **[docs/connector.md](connector.md)**: it needs one more
SQL file in Supabase (`0003_connector_limits.sql`), Supabase's OAuth server switched on, and no new settings on Vercel (it uses the
ones above; `MCP_SITE_ORIGIN` and `MCP_ALLOWED_ORIGINS` are optional). On Render, `ALLOWED_ORIGINS` must contain the website's address.

## Costs and limits (free plans)

- Vercel, Render, Supabase and Groq each have a free plan that is enough to show the project. Free plans change;
  read their pricing pages before you rely on one.
- Groq's free plan has its own rate limit. The app also limits each visitor (`INTERVIEW_ASKS_PER_HOUR`,
  `INTERVIEW_SCORES_PER_HOUR`), kept in the server's memory, so it starts again after a restart.
- Paid plans for the interviewer (a better model for subscribers) are not built; see `docs/interview.md`.
