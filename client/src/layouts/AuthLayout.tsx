/**
 * ============================================================
 * FILE: client/src/layouts/AuthLayout.tsx
 * PURPOSE: The frame around the sign-in and register pages.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): the brand's soft gradient and grain fill the screen. On wide
 *   screens the brand message sits on the left and the form on the right; on a phone they stack.
 *   Staff screens deliberately skip this decoration.
 * RELATED REQUIREMENT: Section 6.3 (visual direction); Section 6.4 (mobile first)
 * ============================================================
 */

import { Outlet } from 'react-router';
import { brand } from '@/brand.config';
import { Icon, type IconName } from '@/components/Icon';
import { LogoMark } from '@/components/LogoMark';
import { ThemeToggle } from '@/components/ThemeToggle';

// ------------------------------------------------------------
// SECTION 1: The promises (only things the system really does)
// ------------------------------------------------------------
const PROMISES: { icon: IconName; text: string }[] = [
  { icon: 'clipboard', text: 'Every claim gets a reference number you can follow.' },
  { icon: 'clock', text: 'See where your claim is and what happens next.' },
  { icon: 'shield', text: 'Your information is protected, and every access is recorded.' },
];

// ------------------------------------------------------------
// SECTION 2: The layout
// ------------------------------------------------------------

/** Draws the decorated frame and the page inside it. */
export function AuthLayout() {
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
          <h2 className="mt-5 hidden text-display lg:block">{brand.tagline}</h2>
          <ul className="mt-8 hidden gap-4 lg:grid">
            {PROMISES.map((promise) => (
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
