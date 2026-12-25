/**
 * ============================================================
 * FILE: e2e/screenshots.spec.ts
 * PURPOSE: Saves a picture of every screen at phone, tablet and desktop width, for the project report.
 * USED BY: "npm run e2e:screenshots" (not part of the normal checks).
 * HOW IT WORKS (plain English): for each role it opens every screen it can reach and saves a full-page
 *   picture at 375, 768 and 1280 px wide into docs/screenshots/<role>/, named after the screen. Run it
 *   after "npm run db:reset" so the pictures show clean demo data.
 * RELATED REQUIREMENT: Section 6.4 (screenshots of every screen at phone, tablet and desktop widths); Section 11 (evidence)
 * ============================================================
 */

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from '@playwright/test';
import {
  nameOf,
  newContext,
  openPage,
  pagesFor,
  PUBLIC_PAGES,
  ROLES,
  type RoleKey,
} from './support';

const SHOTS = [
  { label: 'phone', width: 375, height: 812 },
  { label: 'tablet', width: 768, height: 1024 },
  { label: 'desktop', width: 1280, height: 800 },
] as const;

async function shoot(
  browser: Parameters<typeof newContext>[0],
  folder: string,
  paths: string[],
  role?: RoleKey,
): Promise<void> {
  const directory = resolve(process.cwd(), 'docs', 'screenshots', folder);
  mkdirSync(directory, { recursive: true });

  for (const shot of SHOTS) {
    const context = await newContext(browser, shot, role);
    const page = await context.newPage();
    for (const path of paths) {
      await openPage(page, path);
      await page.screenshot({
        path: resolve(directory, `${nameOf(path)}-${shot.label}.png`),
        fullPage: true,
      });
    }
    await context.close();
  }
}

test('public screens', async ({ browser }) => {
  await shoot(
    browser,
    'public',
    PUBLIC_PAGES.filter((path) => !path.includes('no-such-page')),
  );
});

for (const role of ROLES) {
  test(`${role.label} screens`, async ({ browser }) => {
    await shoot(browser, role.key, await pagesFor(browser, role.key), role.key);
  });
}
