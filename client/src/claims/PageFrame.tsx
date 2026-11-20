/**
 * ============================================================
 * FILE: client/src/claims/PageFrame.tsx
 * PURPOSE: The centred, padded column that the claim pages sit in.
 * USED BY: the start page and the wizard page.
 * HOW IT WORKS (plain English): a narrow readable column (long lines are hard to read) with
 *   comfortable padding on phones.
 * RELATED REQUIREMENT: Section 6.3 (layout); Section 6.4 (mobile first)
 * ============================================================
 */

import type { ReactNode } from 'react';

/** Wraps a claim page's content. */
export function PageFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">{children}</div>;
}
