import { defineConfig, devices } from "@playwright/test";

// The benchmark runs against a production build (what people would actually get), on its own port,
// one test at a time, so nothing else competes for the computer.
const PORT = 3200;

export default defineConfig({
  testDir: "./bench",
  testMatch: "*.bench.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45 * 60 * 1000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    // set BENCH_HEADED=1 to measure in a visible browser window (which may use the graphics card)
    headless: process.env.BENCH_HEADED !== "1",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 10 * 60 * 1000,
  },
});
