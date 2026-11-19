/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- remove this line once Agent 01 adds @playwright/test to devDependencies (see docs/qa/README.md).
import { defineConfig, devices } from "@playwright/test";

/**
 * Agent 09 E2E configuration.
 *
 *   npm run dev -- -p 3009                      (terminal 1)
 *   npx playwright test -c tests/e2e            (terminal 2)
 *
 * E2E_BASE_URL points the same suite at the deployed staging site. Signed-in specs need the
 * staging variables described in tests/e2e/helpers/session.ts and are skipped without them.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3009";

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { outputFolder: "../../playwright-report", open: "never" }]],
  outputDir: "../../test-results",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Optional: use an already-installed Chromium instead of the one Playwright downloads.
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
