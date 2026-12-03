# The Make IT connector

This lets Claude (and coding agents) draw on **your saved boards** after you sign in with your Make IT account. Nobody
installs anything: a person adds one web address, signs in, and says "Allow". It is the hosted version of the
[local MCP server](mcp.md), which works on `.makeit` files in a folder.

> **Status.** Tried for real on 3 December 2026 with **Claude Code**: sign-in through the Supabase project's OAuth server,
> the connector shown as connected, `list_boards` returned the account's boards, and the website's log line for the call
> had a filled-in `client`, so the database limits apply to the app's login. Before that, the whole chain was tried end to
> end (`e2e/connector.spec.ts`: sign-in discovery, registration, the consent page, tokens, the `/mcp` endpoint, the sync
> server, the database rules) against a **pretend** copy of Supabase's OAuth server.
> **Not tried yet:** the Claude app (claude.ai or desktop), a second person's account, a viewer's board being refused, a
> tool that changes a board, and the database limits being hit with the app's real login (only shown to apply).
> [Section 4](#4-the-first-real-try-do-this-once) is the one-time setup and check, for anybody who runs their own copy.

## 1. Use it (for anybody with a Make IT account)

**In Claude** (claude.ai or the desktop app): Customize, Connectors, add a custom connector, and paste

```
https://<the Make IT website>/mcp
```

Claude opens the Make IT sign-in. Sign in, read what the app asks for, and choose **Allow**.

**In Claude Code:**

```powershell
claude mcp add --transport http make-it https://<the Make IT website>/mcp
```

Then sign in when Claude Code asks (inside Claude Code the `/mcp` command shows the connector and starts the sign-in). The
connector is remembered for the folder you ran the command in; add `--scope user` to have it in every folder.

**In another coding agent:** add a remote MCP server (Streamable HTTP, with OAuth sign-in) at the same address. How well each
agent handles the sign-in differs; Claude Code is the one this was built and checked against.

Then talk to it: "list my Make IT boards", "make a board called Shop with a web app, an API and a database", "add a cache
that the API reads", "turn my ER board into SQL".

## 2. The ten tools

The same nine as the [local server](mcp.md#the-nine-tools), now working on saved boards, plus `list_boards`. A board is found
by its **name or id**. Nothing is a file, and every answer about a board says where to open it.

| Tool             | What it does                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `list_boards`    | Your boards: name, id, your role (owner, editor, viewer), when it last changed                                    |
| `create_board`   | Makes a new saved board from nodes and edges (the layout is automatic). The name must be new: nothing is replaced |
| `describe_board` | Describes a board in words, and lists every node with its id                                                      |
| `add_nodes`      | Adds nodes (and arrows) below what is there                                                                       |
| `add_edges`      | Adds arrows between nodes that are there                                                                          |
| `update_node`    | Changes a node's words and/or kind                                                                                |
| `remove_node`    | Removes a node, its words and its arrows                                                                          |
| `export_svg`     | Returns the board as an SVG picture, as text (too big a picture: it says where to export it on the website)       |
| `board_to_code`  | ER diagram to SQL and Prisma, component tree to React files                                                       |
| `compare_boards` | Compares two of your boards                                                                                       |

Changing tools need the **owner or editor** role (a viewer's board is never changed). The changes show up at once for
anybody who has the board open, because they go through the same sync server as the website.

## 3. What an app is allowed to do

The consent page tells the person, and the **database enforces it** (`supabase/migrations/0003_connector_limits.sql`), whatever the
app asks for. An app can see your boards and who is on them, read them, make new ones and change the drawing of boards where
you are an owner or an editor. It can **not** delete or rename a board, invite people, change who is on a board, change
your profile or touch your saved practice interviews. (The sign-in is a normal login of yours with one extra mark, `client_id`,
that says which app it was given to; those rules apply to logins that have it.)

Other safeguards:

- The connector never holds a secret key. It only ever uses the person's own login, which the database and the sync server
  check again.
- It answers only requests that carry a valid login; one person's agent can never reach another person's boards (tested).
- It refuses requests from web pages of other websites, answers only POST, limits the size of a request, and keeps no sessions.
- One person's agent may make **120 calls a minute and 4 at the same time**; over that it gets a 429 with a wait time. This is
  counted in the memory of one running copy of the website, so it bounds a runaway agent but is not an exact quota.
- Answers longer than 100,000 characters are cut, with a note.
- A line is written to the website's log for each call: which tool, how it went, how long, the first 8 characters of the
  person's id and the app. Never what was asked or answered, board names or the login.
- A board that someone else changes at the same time is merged, not overwritten. Two calls on the _same_ board at the same moment
  are not ordered, so agents should call one tool at a time (the usual way).

## 4. The first real try (do this once)

Things that only a real Supabase project and a real Claude can confirm. This was done once, on 3 December 2026, with Claude
Code, and everything below held; anybody who runs their own copy of Make IT does it once too. In this order:

1. **Apply the new database rules.** In Supabase, SQL editor: run `supabase/migrations/0003_connector_limits.sql`.
2. **Turn on Supabase's OAuth server** (it is in beta, per Supabase's own docs): dashboard, Authentication, **OAuth Server**:
   enable it, set the **authorization path** to `/oauth/consent`, and allow **dynamic client registration** (Claude registers
   itself; in Supabase's config file this is `allow_dynamic_registration`). The project's **Site URL** must be the website
   (it already is for sign-in), because the consent page lives there. Supabase asks you to confirm a warning when you
   allow dynamic registration: anybody can then register an app on the project, and a bad one could pick a trustworthy-looking
   name. That is why the consent page says to allow only apps you trust, and why the database limits what any app may do
   (section 3). Apps that were registered show up in the dashboard under Authentication, **OAuth Apps**.
3. **Check the website's settings** on Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SYNC_URL` (already set for the
   website). On Render, `ALLOWED_ORIGINS` must contain the website's address (the connector connects to the sync server from the
   website's address; if you reach the connector through another address, set `MCP_SITE_ORIGIN` to the one in `ALLOWED_ORIGINS`).
   Redeploy after changing a setting.
4. **Check the sign-in document.** Open `https://<website>/.well-known/oauth-protected-resource/mcp`: it should show the connector's address and
   `https://<project>.supabase.co/auth/v1`. If it says "not set up", it lists the missing settings.
5. **Add the connector** (section 1) and sign in. Ask for "list my boards".
6. **Check that the database rules apply.** In the website's logs (Vercel), each call writes a line like
   `{"event":"connector_call","tool":"list_boards","outcome":"ok","ms":412,"user":"5d2f6a1c","client":"..."}`.
   **`client` must be filled in.** If it is `null`, Supabase's login for the app has no `client_id`, the database rules do **not**
   apply to it, and the connector must not be used until that is understood. (On 3 December 2026 it was filled in, and
   Supabase's own user check accepted the app's login, so the change to check the login with public keys was not needed.)
   Vercel's command line can read the line: `vercel logs --environment production --no-branch -q "connector_call"`.

If something is different from what was assumed:

| You see                                                            | Likely cause and what to do                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude says it can not connect, or never shows the sign-in         | The sign-in document (step 4) is wrong or missing; check the website's settings                                                                                                                                                                                       |
| The sign-in page does not appear, or says the request is not valid | OAuth server is off, or the authorization path is not `/oauth/consent`, or Site URL is not the website                                                                                                                                                                |
| Claude registers but the app gets "invalid login" on every call    | Supabase's own user check may not accept the app's login. Tell the developer: the fix is to check the login's signature with Supabase's public keys instead (needs the project's JWT signing keys to be asymmetric); it is a small change in `src/mcp/hosted/auth.ts` |
| "Could not open the board on the sync server"                      | `ALLOWED_ORIGINS` on Render does not include the website's address (or `MCP_SITE_ORIGIN`), or the free Render server was asleep: try again in a minute                                                                                                                |
| `client` is `null` in the log                                      | See step 6. Stop and investigate before real use                                                                                                                                                                                                                      |
| A tool says you have "view-only" access                            | Your role on that board is viewer; ask the owner                                                                                                                                                                                                                      |

## 5. How it works

```
Claude ──(1) POST /mcp, no login──▶ website   ◀── 401 + "sign in with Supabase (see /.well-known/…)"
Claude ──(2) registers itself, sends you to Supabase's sign-in ──▶ /oauth/consent (the website) ──▶ you click Allow
Claude ◀─(3) a login of yours, marked with the app ── Supabase
Claude ──(4) POST /mcp + login ──▶ website: checks the login with Supabase, makes a server for you, runs the tool:
             boards list/create ─▶ Supabase (with your login: its rules decide)
             a board's drawing  ─▶ the sync server (with your login: its roles decide) ─▶ saved in Supabase
```

The code: `src/mcp/hosted/` (the endpoint, the sign-in check, the board store, the sync-server client, the tools, the limits),
`src/mcp/core/` (the logic the local and the hosted tools share), `src/app/mcp` and `src/app/.well-known` (the routes),
`src/app/oauth/consent` (the page), `supabase/migrations/0003_connector_limits.sql` (the rules).

## 6. Known limits

- Boards are found by name or id. Two boards with the same name need the id.
- A board opens on the sync server for each call (a free Render server asleep can take about a minute to wake: a call waits up to 90 seconds).
- `export_svg` only returns pictures up to about 70,000 characters (a board of roughly 12 shapes or more is too big): for those, the answer says
  to export from the website.
- There is no screen yet to see or remove the apps that were allowed (Supabase's dashboard lists them).
- The rate limit is per running copy of the website (see section 3).
- The tools do not move boxes, colour them or group them yet; new boxes go below what is there.
- Supabase's OAuth server is in beta, and was tried for real only with Claude Code (see the status at the top).
- Dynamic registration is on, so anybody can register an app on the project (see section 4, step 2). The consent page and the
  database limits are what contain that.

## 7. Next steps

Joining a **live room** with a visible cursor so people see the agent work; tools that use **branches** (fork, merge); a screen
to **remove** an app's access; trying it in the **Claude app** and with a second account; an exact
(shared) rate limit; and a packaged way to run it somewhere other than the website.
