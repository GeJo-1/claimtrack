/**
 * ============================================================
 * FILE: client/src/layouts/AuthLayout.tsx
 * PURPOSE: The frame around the sign-in and register pages (one look for each of the three portals).
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): the brand's soft gradient and grain fill the screen. On wide
 *   screens the brand message sits on the left and the form on the right; on a phone they stack.
 *   The words on the left depend on the portal (customer, staff or administrator) and come from
 *   client/src/auth/portals.ts. Signed-in staff screens deliberately skip this decoration.
 * RELATED REQUIREMENT: Section 6.3 (visual direction); Section 6.4 (mobile first)
 * ============================================================
 */

import { Outlet } from 'react-router';
import type { Portal } from '@claimtrack/shared';
import { PORTAL_PAGES } from '@/auth/portals';
import { brand } from '@/brand.config';
import { Icon } from '@/components/Icon';
import { LogoMark } from '@/components/LogoMark';
import { ThemeToggle } from '@/components/ThemeToggle';

// ------------------------------------------------------------
// SECTION 1: The layout
// What it does: the promises (only things the system really does) come from the portal's description.
// ------------------------------------------------------------

/** Draws the decorated frame and the page inside it. Customers are the default. */
export function AuthLayout({ portal = 'customer' }: { portal?: Portal }) {
  const page = PORTAL_PAGES[portal];

  return (
    <div className="mesh-bg grain relative min-h-dvh">
      <div className="relative z-10 mx-auto grid min-h-dvh max-w-6xl grid-cols-[minmax(0,1fr)] content-start items-start gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-2 lg:content-center lg:items-center lg:gap-16">
        <section aria-label={`About ${brand.name}`}>
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2.5 font-display text-h3 font-extrabold tracking-tight text-brand">
              <LogoMark size={34} decorative />
              {brand.name}
            </p>
            <ThemeToggle />
          </div>
          {page.badge ? <p className="eyebrow mt-5 hidden lg:block">{page.badge}</p> : null}
          <h2
            className={
              page.badge ? 'mt-2 hidden text-display lg:block' : 'mt-5 hidden text-display lg:block'
            }
          >
            {page.tagline}
          </h2>
          <ul className="mt-8 hidden gap-4 lg:grid">
            {page.promises.map((promise) => (
              <li key={promise.text} className="flex items-center gap-3">
                <span className="ct-medal grid size-10 shrink-0 place-items-center rounded-full text-brand">
                  <Icon name={promise.icon} size={22} weight="duotone" accent />
                </span>
                <span>{promise.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 hidden text-sm text-ink/70 lg:block">
            A demonstration system for a university project. Synthetic data only.
          </p>
        </section>

        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
