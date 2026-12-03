import { defineConfig, devices } from "@playwright/test";

// A port that is unlikely to clash with something else running on this computer.
const PORT = 3100;
// The sync server for the collaboration tests, also on a port that is unlikely to be taken.
const SYNC_PORT = 4455;
// The pretend Supabase for the account tests (see dev-backend/).
const FAKE_SUPABASE_PORT = 54399;
const FAKE_SERVICE_KEY = "fake-service-key";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // The pages are heavy now (two browsers per test, a sync server, a pretend Supabase); more workers
  // than this overload the development server and make tests time out for no real reason.
  workers: 2,
  // The first visit to a page after a change waits for the development server to build it.
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  // A different heavy test now and then times out when the computer is busy (every one of them passes on its
  // own); one more try keeps that from failing the whole run, and the run lists what needed it as "flaky".
  retries: process.env.CI ? 2 : 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    // The tests run with "reduce motion" on, so that nothing is ever caught half-way through an animation.
    // e2e/motion.spec.ts switches it on or off for itself.
    reducedMotion: "reduce",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npm run dev:backend",
      url: `http://localhost:${FAKE_SUPABASE_PORT}/__test/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        FAKE_SUPABASE_PORT: String(FAKE_SUPABASE_PORT),
        SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_KEY,
        // where the pretend OAuth server sends people to allow an app (the connector's consent page)
        FAKE_SITE_URL: `http://localhost:${PORT}`,
      },
    },
    {
      command: `npm run dev -- --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_SYNC_URL: `ws://localhost:${SYNC_PORT}`,
        NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${FAKE_SUPABASE_PORT}`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "fake-anon-key",
        NEXT_PUBLIC_ROLE_CHECK_SECONDS: "1", // so a changed role shows up quickly in the tests
        NEXT_PUBLIC_THUMBNAIL_DELAY_SECONDS: "1", // and a board's picture
        // The interview talks to a pretend Groq (inside the pretend Supabase, see dev-backend/fakeGroq.mjs). These
        // values beat .env.local, so no test can ever reach the real Groq or use the real key.
        GROQ_API_KEY: "fake-groq-key",
        GROQ_BASE_URL: `http://localhost:${FAKE_SUPABASE_PORT}/openai/v1`,
        GROQ_MODEL: "fake-model",
        AI_PROVIDER: "groq",
        INTERVIEW_REQUIRE_SIGN_IN: "true", // like a real deployment: the AI needs a signed-in person
      },
    },
    {
      command: "npm run server",
      url: `http://localhost:${SYNC_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        PORT: String(SYNC_PORT),
        HOST: "127.0.0.1",
        SUPABASE_URL: `http://localhost:${FAKE_SUPABASE_PORT}`,
        SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE_KEY,
        RECHECK_SECONDS: "1",
        SAVE_DEBOUNCE_SECONDS: "0.3",
        SAVE_MAX_WAIT_SECONDS: "1",
      },
    },
  ],
});
