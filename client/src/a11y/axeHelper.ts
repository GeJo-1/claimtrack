/**
 * ============================================================
 * FILE: client/src/a11y/axeHelper.ts
 * PURPOSE: Runs the axe accessibility checker on a piece of the page and returns plain-English problems.
 * USED BY: client/src/a11y/accessibility.test.tsx
 * HOW IT WORKS (plain English): axe is a widely used checker that knows the accessibility rules
 *   (every field has a label, every button has a name, images have text alternatives, ARIA attributes are
 *   valid, headings are in order...). This helper hands it a part of the page and turns every problem it
 *   finds into one short line: the rule, how serious it is, what is wrong, and which element. An empty
 *   list means the part passed. Two rules are switched off because they cannot work in the test
 *   browser (jsdom): colour contrast (it needs real painted colours, so it is checked in Stage 7.4 in a
 *   real browser) and "everything must sit in a landmark" (we check small pieces, not whole pages).
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 6 (WCAG 2.2 AA); Section 9 (accessibility checks)
 * ============================================================
 */

import axe from 'axe-core';

/** Returns one line per accessibility problem found inside `root`. An empty list means it passed. */
export async function accessibilityProblems(root: Element): Promise<string[]> {
  const results = await axe.run(root, {
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  });

  return results.violations.map((violation) => {
    const where = violation.nodes
      .slice(0, 3)
      .map((node) => String(node.target))
      .join(' | ');
    return `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help} -> ${where}`;
  });
}
