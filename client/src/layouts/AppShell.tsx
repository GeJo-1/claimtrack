/**
 * ============================================================
 * FILE: client/src/layouts/AppShell.tsx
 * PURPOSE: The frame around every signed-in page: header, navigation, sign-out.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): 1) the navigation shows only the links for the person's role
 *   2) officers and supervisors also get a collapsible left sidebar on wide screens (StaffSidebar)
 *   with a wider work area (supervisors also see their approvals and assignment pages)
 *   a "skip to main content" link helps keyboard users 3) signing out tells the server (which
 *   ends the session), then the guards send the person to the sign-in page 4) every role gets a
 *   "My profile" link (in the menu, and on the name shown in the header) and the footer links to the
 *   privacy notice. Later steps add links to NAV_BY_ROLE as the pages are built.
 *   5) customers on phones (below 640 px) get a tab bar fixed to the bottom of the screen (CustomerTabBar)
 *   instead of the top menu, so the main places are under the thumb; the matching top links and the header
 *   bell are hidden on phones, so each destination appears once on any screen size. The tab bar is left
 *   out on the claim wizard, which has its own step buttons.
 * RELATED REQUIREMENT: Section 4 (roles); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ROLE_LABELS, type Role } from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { homeFor } from '@/auth/homeFor';
import { brand } from '@/brand.config';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { LogoMark } from '@/components/LogoMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useToast } from '@/components/Toast';
import { messageFor } from '@/lib/api';
import { cn } from '@/lib/cn';
import { NotificationBell } from '@/notifications/NotificationBell';
import { NotificationsProvider } from '@/notifications/NotificationsProvider';
import { CustomerTabBar } from './CustomerTabBar';
import { tabBarVisible } from './customerTabs';
import { STAFF_NAV, StaffSidebar, SUPERVISOR_MENU, type StaffNavItem } from './StaffSidebar';

// ------------------------------------------------------------
// SECTION 1: Navigation by role
// ------------------------------------------------------------
type NavItem = StaffNavItem;

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  CUSTOMER: [{ to: '/claims', label: 'My claims', icon: 'clipboard' }],
  CLAIMS_OFFICER: STAFF_NAV,
  SUPERVISOR: SUPERVISOR_MENU,
  ADMIN: [
    { to: '/admin', label: 'Administration', icon: 'shield', end: true },
    { to: '/admin/users', label: 'Users', icon: 'users' },
    { to: '/admin/claim-types', label: 'Claim types', icon: 'queue' },
    { to: '/admin/settings', label: 'Settings', icon: 'clock' },
    { to: '/manage', label: 'Management', icon: 'dashboard', end: true },
    { to: '/manage/sla', label: 'SLA monitor', icon: 'clock' },
    { to: '/manage/insights', label: 'Bottlenecks and flags', icon: 'eye' },
    { to: '/manage/audit', label: 'Audit log', icon: 'clipboard' },
    { to: '/manage/reports', label: 'Reports', icon: 'document' },
  ],
};

// ------------------------------------------------------------
// SECTION 2: The shell
// ------------------------------------------------------------

/** Draws the header and the page below it. */
function ShellFrame() {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const { pathname } = useLocation();
  if (!user) return null; // the guards make sure this never happens
  // Officers and supervisors get a left sidebar on wide screens; everyone else keeps the top menu.
  const isStaff = user.role === 'CLAIMS_OFFICER' || user.role === 'SUPERVISOR';
  // Customers on phones get the bottom tab bar (and so do not need the top links or the header bell there).
  const showTabs = user.role === 'CUSTOMER' && tabBarVisible(pathname);

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    try {
      await signOut();
      toast.info('You have been signed out.');
    } catch (error) {
      toast.error(messageFor(error));
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-card focus:bg-card focus:px-4 focus:py-2 focus:shadow-floating"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-line bg-card/80 shadow-[inset_0_-1px_0_var(--lit),0_8px_24px_-16px_color-mix(in_srgb,var(--shadow-tint)_40%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:gap-x-6 sm:px-6">
          <Link
            to={homeFor(user.role)}
            className="flex items-center gap-2.5 font-display text-h3 font-extrabold tracking-tight text-brand"
          >
            <LogoMark size={30} decorative />
            {brand.name}
          </Link>

          <nav
            aria-label="Main"
            className={cn(
              'order-last w-full gap-1 overflow-x-auto sm:order-0 sm:w-auto sm:flex-1',
              // Below 640 px the tab bar replaces this menu; from 640 px up the menu is shown as usual.
              showTabs ? 'hidden sm:flex' : 'flex',
              isStaff ? 'lg:hidden' : undefined,
            )}
          >
            {NAV_BY_ROLE[user.role].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                {...(item.end ? { end: true } : {})}
                className={() =>
                  cn(
                    'ct-nav flex min-h-11 items-center gap-2 px-4 text-base font-semibold whitespace-nowrap',
                  )
                }
              >
                <Icon name={item.icon} weight="duotone" accent />
                {item.label}
              </NavLink>
            ))}
            {/* Everyone has a profile page, whatever their role. */}
            <NavLink
              to="/profile"
              className={() =>
                cn(
                  'ct-nav flex min-h-11 items-center gap-2 px-4 text-base font-semibold whitespace-nowrap',
                )
              }
            >
              <Icon name="user" weight="duotone" accent />
              My profile
            </NavLink>
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle />
            {/* On phones the tab bar has its own Notifications tab, so the bell would repeat it. */}
            <div className={showTabs ? 'hidden sm:block' : undefined}>
              <NotificationBell />
            </div>
            <Link
              to="/profile"
              className="hidden rounded-control px-2 py-1 text-right text-sm leading-tight hover:bg-well sm:block"
              title="My profile"
            >
              <span className="block font-semibold">
                {user.firstName} {user.lastName}
              </span>
              <span className="block text-ink/70">{ROLE_LABELS[user.role]}</span>
            </Link>
            <Button
              variant="secondary"
              icon="signOut"
              loading={signingOut}
              onClick={handleSignOut}
              aria-label="Sign out"
              className="px-3! sm:px-5!"
            >
              <span className="sr-only sm:not-sr-only">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {isStaff ? (
        // Staff: the sidebar and a wider work area (calm and dense, for tables).
        <div className="mx-auto flex w-full max-w-360 flex-1 items-start">
          <StaffSidebar items={NAV_BY_ROLE[user.role]} />
          <main
            id="main"
            tabIndex={-1}
            className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8"
          >
            <Outlet />
          </main>
        </div>
      ) : (
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8"
        >
          <Outlet />
        </main>
      )}

      {/* The extra space under the footer on phones keeps it clear of the fixed tab bar. */}
      <footer
        className={cn(
          'border-t border-line pt-4 text-center text-sm text-ink/70',
          showTabs ? 'pb-24 sm:pb-4' : 'pb-4',
        )}
      >
        Demonstration system. Synthetic data only.{' '}
        <Link to="/privacy" className="font-semibold underline underline-offset-2">
          Privacy notice
        </Link>
      </footer>

      {showTabs ? <CustomerTabBar /> : null}
    </div>
  );
}

/** The signed-in frame. It also keeps the unread count (header bell and phone tab bar) fresh. */
export function AppShell() {
  return (
    <NotificationsProvider>
      <ShellFrame />
    </NotificationsProvider>
  );
}
