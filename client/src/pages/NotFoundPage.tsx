/**
 * ============================================================
 * FILE: client/src/pages/NotFoundPage.tsx
 * PURPOSE: Shown when the web address matches no page.
 * USED BY: client/src/AppRoutes.tsx (the catch-all route).
 * HOW IT WORKS (plain English): a friendly message and a link to "/", which sends people to
 *   their own home page or to sign in.
 * RELATED REQUIREMENT: Section 6.1 (error states)
 * ============================================================
 */

import { Link } from 'react-router';
import { Icon } from '@/components/Icon';

/** Draws the "page not found" message. */
export default function NotFoundPage() {
  return (
    <main className="mesh-bg grid min-h-dvh place-items-center px-5 text-center">
      <div className="max-w-md">
        <Icon name="search" size={56} weight="duotone" className="mx-auto text-brand" />
        <h1 className="mt-4 text-h2">We could not find that page</h1>
        <p className="mt-2 text-ink/70">The address may be mistyped, or the page may have moved.</p>
        <Link
          to="/"
          className="mt-6 inline-block font-semibold text-brand underline underline-offset-4"
        >
          Go to the start
        </Link>
      </div>
    </main>
  );
}
