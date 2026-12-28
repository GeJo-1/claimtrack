/**
 * ============================================================
 * FILE: client/src/layouts/PublicLayout.tsx
 * PURPOSE: The frame for public pages: header with sign-in links, page, footer. One look for the customer
 *   site and one for the staff portal.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): the header shows "Sign in" (to THIS portal's sign-in page) and, on the
 *   customer site only, "Create account" to visitors, and a "Go to my workspace" link to people already
 *   signed in. The footer links to all three sign-in pages. On wide screens the section
 *   links sit in the header; on phones and tablets they live behind a menu button that opens a
 *   panel below the header. Pages that are not a landing page (such as the privacy notice) pass
 *   showSections={false}, which hides those links and the menu button. The footer also links to the
 *   privacy notice. The brand's gradient and grain sit behind everything.
 * RELATED REQUIREMENT: Section 6.3 (visual direction); Section 6.4 (mobile first); Goal 2 (accessibility)
 * ============================================================
 */

import { useEffect, useId, useState } from 'react';
import { Link, Outlet } from 'react-router';
import type { Portal } from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { homeFor } from '@/auth/homeFor';
import { PORTAL_ORDER, PORTAL_PAGES } from '@/auth/portals';
import { brand } from '@/brand.config';
import { Icon } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { LogoMark } from '@/components/LogoMark';
import { ThemeToggle } from '@/components/ThemeToggle';

// ------------------------------------------------------------
// SECTION 1: Header buttons that depend on who is visiting
// ------------------------------------------------------------
/** The portals that have a public landing page (administrators do not). */
type PublicPortal = Exclude<Portal, 'admin'>;

function HeaderActions({ portal }: { portal: PublicPortal }) {
  const { status, user } = useAuth();
  if (status === 'loading') return <div className="h-11 w-24" aria-hidden="true" />;
  if (user) {
    return (
      <LinkButton to={homeFor(user.role)} icon="arrowRight">
        <span className="sm:hidden">Workspace</span>
        <span className="hidden sm:inline">Go to my workspace</span>
      </LinkButton>
    );
  }
  return (
    <>
      <LinkButton to={PORTAL_PAGES[portal].loginPath} variant="secondary">
        Sign in
      </LinkButton>
      {/* Only customers can create an account. In a wrapper, because a button's own display style would override "hidden". */}
      {portal === 'customer' ? (
        <span className="hidden md:inline-flex">
          <LinkButton to="/register">Create account</LinkButton>
        </span>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------
// SECTION 2: The layout
// ------------------------------------------------------------
const SECTIONS: Record<PublicPortal, { href: string; label: string }[]> = {
  customer: [
    { href: '#how-it-works', label: 'How it works' },
    { href: '#claim-types', label: 'Claim types' },
    { href: '#your-data', label: 'Your data' },
  ],
  staff: [
    { href: '#officers', label: 'Claims officers' },
    { href: '#supervisors', label: 'Supervisors' },
    { href: '#accountability', label: 'Accountability' },
  ],
};

const MENU_LINK =
  'flex min-h-12 items-center rounded-card px-4 font-semibold text-ink/90 hover:bg-ink/5';

/** Draws the public frame and the page inside it. The customer site is the default. */
export function PublicLayout({
  portal = 'customer',
  showSections = true,
}: {
  portal?: PublicPortal;
  /** False for pages that are not a landing page: no section links and no menu button. */
  showSections?: boolean;
}) {
  const { user } = useAuth();
  const sections = showSections ? SECTIONS[portal] : [];
  const [menuOpen, setMenuOpen] = useState(false);
  const panelId = useId();

  // While the menu is open, the Escape key closes it.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="mesh-bg grain relative flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-card focus:px-4 focus:py-2 focus:shadow-floating"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-6 sm:px-6">
          <Link
            to={PORTAL_PAGES[portal].landingPath ?? '/'}
            className="flex shrink-0 items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-brand sm:text-h3"
          >
            <LogoMark size={30} decorative />
            {/* On the very smallest phones only the mark is shown, so the header buttons fit. */}
            <span className="max-[22rem]:sr-only">{brand.name}</span>
          </Link>

          {/* Wide screens: the section links sit in the header. */}
          {showSections ? (
            <nav aria-label="Sections" className="hidden flex-1 gap-1 lg:flex">
              {sections.map((section) => (
                <a
                  key={section.href}
                  href={section.href}
                  className="ct-nav flex min-h-11 items-center px-4 font-semibold"
                >
                  {section.label}
                </a>
              ))}
            </nav>
          ) : null}

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <HeaderActions portal={portal} />
            {/* Phones and tablets: a button that opens the same links in a panel. */}
            {showSections ? (
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-controls={panelId}
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setMenuOpen((open) => !open)}
                className="ct-btn ct-btn--secondary inline-flex size-11 shrink-0 items-center justify-center lg:hidden"
              >
                <Icon name={menuOpen ? 'menuClose' : 'menu'} size={22} />
              </button>
            ) : null}
          </div>
        </div>

        {showSections && menuOpen ? (
          <nav id={panelId} aria-label="Mobile sections" className="border-t border-line lg:hidden">
            <div className="mx-auto grid max-w-6xl gap-1 px-4 py-3 sm:px-6">
              {sections.map((section) => (
                <a key={section.href} href={section.href} onClick={closeMenu} className={MENU_LINK}>
                  {section.label}
                </a>
              ))}
              {/* "Create account" is hidden from the header on small screens, so it lives here. */}
              {user || portal !== 'customer' ? null : (
                <Link to="/register" onClick={closeMenu} className={MENU_LINK}>
                  Create account
                </Link>
              )}
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main" tabIndex={-1} className="relative z-10 flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="relative z-10 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-ink/70 sm:px-6">
          <p>
            {brand.name}: a demonstration system. Synthetic data only. A final-year project by UPSA
            Group 49.
          </p>
          <p>Designed around the Data Protection Act, 2012 (Act 843).</p>
          <nav aria-label="Footer" className="flex w-full flex-wrap gap-x-5 gap-y-1">
            <Link to="/privacy" className="font-semibold underline underline-offset-4">
              Privacy notice
            </Link>
            {PORTAL_ORDER.map((entry) => (
              <Link
                key={entry}
                to={PORTAL_PAGES[entry].loginPath}
                className="font-semibold underline underline-offset-4"
              >
                {PORTAL_PAGES[entry].signInLabel}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
