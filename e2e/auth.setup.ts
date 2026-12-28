/**
 * ============================================================
 * FILE: e2e/auth.setup.ts
 * PURPOSE: Signs in as each demo role once and saves the session, so the real tests do not sign in again and again.
 * USED BY: Playwright (the "setup" job, which runs before the others).
 * HOW IT WORKS (plain English): for each role it opens THAT ROLE'S sign-in page (customers, staff and
 *   administrators each have their own), types the demo email and the
 *   synthetic demo password, presses "Sign in", and notes which page the app sends that role to. The
 *   session is saved in e2e/.auth (which is never committed). Signing in only once per role also keeps
 *   well under the server's limit on sign-in attempts.
 * RELATED REQUIREMENT: Section 9 (end-to-end checks)
 * ============================================================
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { test as setup } from '@playwright/test';
import { AUTH_DIR, authFile, DEMO_PASSWORD, HOMES_FILE, newContext, ROLES } from './support';

setup('sign in as every demo role', async ({ browser }) => {
  mkdirSync(AUTH_DIR, { recursive: true });
  const homes: Record<string, string> = {};

  for (const role of ROLES) {
    const context = await newContext(browser, { width: 1280, height: 800 });
    const page = await context.newPage();

    try {
      await page.goto(role.login);
    } catch {
      throw new Error(
        'Could not open http://localhost:5173. Start the app first (your usual "npm run dev") and leave it running.',
      );
    }

    await page.getByLabel('Email address').fill(role.email);
    await page.getByLabel('Password', { exact: true }).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL((url) => url.pathname !== role.login, { timeout: 20_000 });

    homes[role.key] = new URL(page.url()).pathname;
    await context.storageState({ path: authFile(role.key) });
    await context.close();
  }

  writeFileSync(HOMES_FILE, JSON.stringify(homes, null, 2));
});
