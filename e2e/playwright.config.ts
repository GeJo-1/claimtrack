/**
 * ============================================================
 * FILE: e2e/playwright.config.ts
 * PURPOSE: Settings for the real-browser checks (Playwright).
 * USED BY: "npm run e2e" and "npm run e2e:screenshots".
 * HOW IT WORKS (plain English): Playwright drives a real Chrome browser against the running app. There are
 *   three jobs, run in this order: 1) "setup" signs in each demo role once and remembers the session
 *   2) "checks" runs the responsive and accessibility tests 3) "screenshots" (only when asked) saves
 *   pictures of every screen for the report. The app must already be running at http://localhost:5173
 *   (start it with your usual "npm run dev" in another terminal and leave it running). One test runs at a
 *   time on purpose: the server limits how many requests one computer may send per minute.
 * RELATED REQUIREMENT: Section 6.4 (Playwright responsive tests); Section 9 (end-to-end checks)
 * ============================================================
 */

import { defineConfig, devices } from '@playwright/test';

/**
 * Which browser to drive. By default it is the Microsoft Edge already installed on Windows, so nothing
 * has to be downloaded. To use Google Chrome instead, set PW_CHANNEL=chrome. To use the browser that
 * Playwright downloads itself ("npx playwright install chromium"), set PW_CHANNEL=bundled.
 */
const channel = process.env.PW_CHANNEL ?? 'msedge';

export default defineConfig({
  testDir: '.',
  outputDir: './.output',
  timeout: 240_000,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Desktop Chrome'],
    ...(channel === 'bundled' ? {} : { channel }),
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'checks',
      testMatch: /(responsive|accessibility)\.spec\.ts/,
      dependencies: ['setup'],
    },
    {
      name: 'screenshots',
      testMatch: /screenshots\.spec\.ts/,
      dependencies: ['setup'],
    },
  ],
});
