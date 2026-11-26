import { defineConfig, devices } from "@playwright/test";

// A port that is unlikely to clash with something else running on this computer.
const PORT = 3100;
// The sync server for the collaboration tests, also on a port that is unlikely to be taken.
const SYNC_PORT = 4455;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `npm run dev -- --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { NEXT_PUBLIC_SYNC_URL: `ws://localhost:${SYNC_PORT}` },
    },
    {
      command: "npm run server",
      url: `http://localhost:${SYNC_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: { PORT: String(SYNC_PORT), HOST: "127.0.0.1" },
    },
  ],
});
