/**
 * ============================================================
 * FILE: e2e/responsive.spec.ts
 * PURPOSE: Proves every screen fits every screen size: nothing sticks out sideways, buttons are big enough to tap, no errors in the console.
 * USED BY: "npm run e2e".
 * HOW IT WORKS (plain English): for each role and each size from the brief (320, 375, 768 and 1024 px wide)
 *   it opens every screen that role can reach and checks three things: 1) no content past the right
 *   edge, so nobody has to scroll sideways 2) on phone and tablet widths, every button and field is at
 *   least 44 x 44 px 3) the browser console shows no errors. One test per role and size collects the
 *   problems from ALL its screens, so a failure lists everything at once instead of one at a time.
 * RELATED REQUIREMENT: Section 6.4 (responsive behaviour, tap targets, console errors); Goal 2 (accessibility)
 * ============================================================
 */

import { expect, test } from '@playwright/test';
import {
  newContext,
  openPage,
  overflowProblem,
  pagesFor,
  PUBLIC_PAGES,
  ROLES,
  SIZES,
  smallTargets,
  watchConsole,
  type RoleKey,
} from './support';

/** Phones and tablets are touched; laptops mostly are not, so the fingertip rule applies up to 768 px. */
const TOUCH_MAX_WIDTH = 768;

async function problemsAcross(
  browser: Parameters<typeof newContext>[0],
  size: (typeof SIZES)[number],
  paths: string[],
  role?: RoleKey,
): Promise<string[]> {
  const context = await newContext(browser, size, role);
  const page = await context.newPage();
  const watch = watchConsole(page);
  const problems: string[] = [];

  for (const path of paths) {
    await openPage(page, path);

    const overflow = await overflowProblem(page);
    if (overflow) problems.push(`${path}: ${overflow}`);

    if (size.width <= TOUCH_MAX_WIDTH) {
      for (const small of await smallTargets(page))
        problems.push(`${path}: ${small} (needs 44x44)`);
    }
  }

  problems.push(...watch.errors.map((error) => `console error: ${error}`));
  await context.close();
  return problems;
}

for (const size of SIZES) {
  test(`public pages at ${size.width}px`, async ({ browser }) => {
    const problems = await problemsAcross(browser, size, PUBLIC_PAGES);
    expect(problems, 'Problems found').toEqual([]);
  });

  for (const role of ROLES) {
    test(`${role.label} screens at ${size.width}px`, async ({ browser }) => {
      const paths = await pagesFor(browser, role.key);
      expect(paths.length, 'no screens were found to check').toBeGreaterThan(0);

      const problems = await problemsAcross(browser, size, paths, role.key);
      expect(problems, `Problems found (${paths.length} screens: ${paths.join(', ')})`).toEqual([]);
    });
  }
}
