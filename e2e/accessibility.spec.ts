/**
 * ============================================================
 * FILE: e2e/accessibility.spec.ts
 * PURPOSE: Runs the axe accessibility checker in a real browser on every screen, in the light and the dark theme.
 * USED BY: "npm run e2e".
 * HOW IT WORKS (plain English): the earlier accessibility test (Stage 7.3) could not check colours because
 *   its pretend browser paints nothing. A real browser can, so this one checks everything axe knows at the
 *   WCAG 2.2 AA level, including whether text is easy enough to read against its background, once with
 *   the light theme and once with the dark theme. It lists each problem with the page, the rule and the
 *   element, and for colours it says which colours were found and the ratio.
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 6 (WCAG 2.2 AA, contrast in both themes); Section 9
 * ============================================================
 */

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  newContext,
  openPage,
  pagesFor,
  PUBLIC_PAGES,
  ROLES,
  settle,
  type RoleKey,
} from './support';

const THEMES = ['light', 'dark'] as const;
const DESKTOP = { width: 1280, height: 800 };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function problemsAcross(
  browser: Parameters<typeof newContext>[0],
  theme: (typeof THEMES)[number],
  paths: string[],
  role?: RoleKey,
): Promise<string[]> {
  const context = await newContext(browser, DESKTOP, role, { colorScheme: theme });
  // The app remembers the chosen theme in the browser's storage, so set it before any page loads.
  await context.addInitScript((chosen) => {
    try {
      window.localStorage.setItem('claimtrack-theme', chosen);
    } catch {
      /* storage not available: the colour-scheme setting above still applies */
    }
  }, theme);

  const page = await context.newPage();
  const problems: string[] = [];

  for (const path of paths) {
    await openPage(page, path);

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (isDark !== (theme === 'dark')) {
      problems.push(
        `${path}: the ${theme} theme was not applied (the test cannot check this theme)`,
      );
      continue;
    }

    await settle(page);
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    for (const violation of results.violations) {
      for (const node of violation.nodes.slice(0, 3)) {
        const detail = node.any[0]?.message ?? violation.help;
        problems.push(
          `${path}: ${violation.id} (${violation.impact ?? '?'}) ${String(node.target)} -> ${detail}`,
        );
      }
    }
  }

  await context.close();
  return problems;
}

for (const theme of THEMES) {
  test(`public pages, ${theme} theme`, async ({ browser }) => {
    const problems = await problemsAcross(browser, theme, PUBLIC_PAGES);
    expect(problems, 'Accessibility problems found').toEqual([]);
  });

  for (const role of ROLES) {
    test(`${role.label} screens, ${theme} theme`, async ({ browser }) => {
      const paths = await pagesFor(browser, role.key);
      const problems = await problemsAcross(browser, theme, paths, role.key);
      expect(problems, `Accessibility problems found (${paths.length} screens)`).toEqual([]);
    });
  }
}
