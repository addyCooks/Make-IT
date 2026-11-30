import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Takes the pictures for the landing page and the README (see scripts/media/). It is not part of the test run:
// start it by hand with `npm run media:capture`. It uses the same pretend servers as the end-to-end tests, so
// the AI interviewer in the pictures is the stand-in AI of dev-backend/fakeGroq.mjs.
export default defineConfig({
  ...base,
  testDir: "./scripts/media",
  testMatch: "*.media.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
});
