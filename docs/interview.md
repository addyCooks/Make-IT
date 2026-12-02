# Practice interview (Phase 11)

A practice system design interview inside the whiteboard, for the person using the app: they pick a topic, draw
their design, and an AI plays the interviewer. It is **a demo for the owner of the project** for now: it runs on
one free Groq key, there are no paid plans yet (see "What comes later").

## How to use it

1. Press the chat button at the top left (next to the code button). Pick a topic (Design WhatsApp, a URL shortener,
   Uber, the Instagram feed, a rate limiter) or write your own, and 30, 45 or 60 minutes. Press **Start the clock**.
2. A countdown shows at the top left and a panel opens on the right (it takes turns with the code panel).
3. Draw your design. Press **Ask interviewer** whenever you like: the AI looks at your board and asks **one**
   follow-up question ("What happens if the API Server fails?"). Type your answer in the reply box (Enter sends); your
   replies go to the interviewer with the next question and into the final score.
4. When time is up the panel says so, but nothing is cut off. Press **End interview** (it asks first) to get the
   result: four scores out of 10 (scalability, reliability, data design, communication), the overall score, **three
   things done well** and **three to improve**.
5. If you are signed in, the interview is **saved to your account** by itself. **My past interviews** (or
   `/interviews`) lists them: open one to see its score, the whole chat and the board as the AI read it, download the
   board as a `.makeit` file to open again, or delete it.

Hiding the panel does not end the interview, and a reload brings it back (the chat, the clock and the result are kept
in this browser as it goes).

## Setting it up (the free Groq key)

The AI is **Groq** (groq.com, which has a free tier), reached from the app's own server routes. The key never reaches
the browser.

1. Make a free key at https://console.groq.com (API Keys).
2. Put it in `.env.local` (this file is not committed; `.gitignore` skips it): `GROQ_API_KEY=...`
3. Restart `npm run dev`.

| Setting (all read only by the server)                  | Meaning                                                                                                                |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`                                         | the key. Empty: "Ask interviewer" says the AI is not set up and how to fix it                                          |
| `GROQ_MODEL`                                           | the model to ask. Default `openai/gpt-oss-120b` (it was on Groq's list when this was written)                          |
| `GROQ_BASE_URL`                                        | where Groq is. Only the tests change it (to the pretend Groq)                                                          |
| `AI_PROVIDER`                                          | which AI answers: `groq` (default). Reserved for a better, paid one later                                              |
| `INTERVIEW_REQUIRE_SIGN_IN`                            | must a person be signed in to use the AI? `true`/`false`; empty means true in a production build, false in development |
| `INTERVIEW_ASKS_PER_HOUR`, `INTERVIEW_SCORES_PER_HOUR` | how often one visitor may ask for a question (40) and for a score (10) per hour                                        |

Groq's free limits and model list change over time; if you get "free limit is reached", wait the seconds it says.

## What the AI sees

Not a picture: a short written description of the board, made by `describeDiagram`
(`src/lib/ai/diagramText.ts`), a pure function with tests:

```
Board summary: 3 components, 2 connections.

Components:
- Phone (rectangle)
- Chat Server (rectangle)
- Database (ellipse)

Connections:
- Phone -> Chat Server: "WebSocket"
- Chat Server -> Database
```

Boxes (rectangle, diamond, ellipse) are named by the words inside them; arrows have a direction (from the
arrowheads), and words next to an arrow are its label; groups, loose notes (text on its own, and sticky notes, which
are listed as notes unless an arrow points at one, and then it is a component) and what could not be read (freehand
drawings, plain lines) are listed too. This text, the topic, the time left and the chat are what is sent to Groq when
you press "Ask interviewer" or end the interview. (The app says so on the start screen.)

## How it is built

- **All the prompts are in one file**, `src/lib/ai/prompts.ts`: the topics, the interviewer's and the scorer's
  instructions, and the functions that put a request together. Tweak them there. The candidate's replies and the
  board description are marked as data, not instructions, and each reply is kept to one line so it cannot pass for the
  interviewer's line.
- `src/lib/ai/score.ts` reads the scorer's answer (JSON, possibly in a code fence; scores kept to whole numbers 0-10).
  An answer that cannot be read is asked for **once more**, showing the AI what was wrong, and then reported clearly.
- `src/lib/ai/provider.ts` is the one interface the rest of the app knows: send messages, get text back, or an
  `AiError` with a plain message (key refused, free limit reached with the seconds to wait, Groq down, no network, too
  slow, empty answer). `groq.ts` is the Groq provider; the key never appears in a message.
- `src/lib/ai/handlers.ts` checks a request (a topic, a length, the time left, the board text, the chat: each with a
  size limit), applies the rate limit (`rateLimit.ts`, a sliding window), asks the AI and returns a status and a body.
  The two routes `src/app/api/interview/question` and `.../score` only read the request and send that result.
- `src/store/interviewStore.ts` is the interview itself (clock, chat, ask, reply, finish, keep over a reload, save).
  The screens are in `src/components/board/interview/` and `src/components/interviews/`.

## Saved interviews

`supabase/migrations/0002_interviews.sql` adds `public.interviews`. Row level security: **you can see, add and delete
only your own, and nobody can edit one**; sizes and ranges are checked by the database. `src/lib/interviews/api.ts`
saves, lists, opens and deletes. **Run the migration in your Supabase project when you set one up** (like
`0001_boards.sql`; see `docs/accounts.md`).

## Tests

- **Unit (199 new):** the board description, the prompts, the score reader, the rate limiter, the Groq provider (with a
  pretend `fetch`), the request checks and handlers (with a pretend AI), the route client, the clock, the interview
  state (with a pretend server, clock, board and storage), the saved-interview API (pretend Supabase client), and the
  security rules of the new table, which run in a real PostgreSQL (the embedded PGlite): 20 tests.
- **End to end (12 new):** `e2e/interview.spec.ts` against a **pretend Groq** (`dev-backend/fakeGroq.mjs`, mounted in the
  pretend Supabase). `playwright.config.ts` gives the app's server a fake key and the pretend address, and those beat
  `.env.local`, so **no test can use the real Groq or the real key**. The pretend answers are made from what it is
  sent, so the tests prove the board, the chat and the time really reach the AI. They cover the whole interview, a
  reload, the clock (with a fake clock), the AI refusing, an unreadable evaluation asked for again, saving, listing,
  opening, downloading, deleting, and another person not seeing my interviews.
- **By hand, once:** the Groq provider and the scoring prompt were tried against the real Groq with the real key (a
  question and a score came back, and the score parsed).

## What comes later (not built)

- **Paid plans.** The idea: free signed-in users keep using the free Groq interviewer; paying subscribers get a better
  interviewer on Claude (Anthropic's API, with their official `@anthropic-ai/sdk`) or other paid AIs. The AI is behind
  the `ChatProvider` interface and `AI_PROVIDER`, so that is another provider plus a setting. Payments (Stripe or
  similar), plans, and who gets which AI are a separate piece of work.

## Who may use it

In a production build (and whenever `INTERVIEW_REQUIRE_SIGN_IN=true`) the two AI routes **need a signed-in person**:
the browser sends its login token, and the server asks Supabase whose it is (`whoIsAsking` in `src/lib/ai/server.ts`;
a forged, old or missing token counts as nobody, and so does a Supabase that cannot be reached). Without one the answer
is "Sign in to use the AI interviewer". The limits then count **per account** (`user:<id>`) instead of per address.
While you develop on your own computer the setting is off by default, so the demo works with no account.

## Known limits

- The rate limit lives in one server process's memory: a restart resets it and several server copies count separately.
- A free model asks plainer questions and scores less carefully than a strong one; the scorer is told to be strict.
- The interview is yours alone (it is not shared in a room), the chat sent to the AI is at most the last 60 lines, and
  a huge board description is cut to 19,000 characters.
- Saving needs an account, and nothing was tried against a real Supabase project (only the pretend one and an embedded
  PostgreSQL).
- `CLAUDE.md` still lists "Claude API" as the interviewer's AI; it is not changed until you say so.
