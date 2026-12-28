/**
 * ============================================================
 * FILE: client/src/layouts/customerTabs.ts
 * PURPOSE: The list of tabs on the customer's phone tab bar, and the rule for when the bar is shown.
 * USED BY: client/src/layouts/CustomerTabBar.tsx and client/src/layouts/AppShell.tsx.
 * HOW IT WORKS (plain English): 1) each tab has a name, an icon, an address and a small rule that says
 *   "is this tab the page I am on?" 2) the brief lists Home and My claims as two tabs, but in ClaimTrack
 *   the customer's home IS the My claims page, so there are four tabs, not five 3) "My claims" stays lit
 *   on a claim's own page, but not on the "start a claim" page, which has its own tab 4) the bar is hidden
 *   on the claim wizard (a focused, step-by-step task with its own buttons at the bottom), so the two
 *   never fight for the same space.
 *   This is a plain file (no screen drawing) so it can be tested on its own.
 * RELATED REQUIREMENT: Section 7 (customer bottom tab bar on phones); Goal 2 (accessibility)
 * ============================================================
 */

import type { IconName } from '@/components/Icon';

// ------------------------------------------------------------
// SECTION 1: The tabs
// ------------------------------------------------------------
export type CustomerTab = {
  to: string;
  label: string;
  icon: IconName;
  /** Takes the current web address (without the question mark part); says whether this tab is "here". */
  isActive: (pathname: string) => boolean;
};

export const CUSTOMER_TABS: CustomerTab[] = [
  {
    to: '/claims',
    label: 'My claims',
    icon: 'clipboard',
    isActive: (pathname) => pathname === '/claims' || /^\/claims\/(?!new(\/|$))/.test(pathname),
  },
  {
    to: '/claims/new',
    label: 'New claim',
    icon: 'plus',
    isActive: (pathname) => pathname === '/claims/new',
  },
  {
    to: '/notifications',
    label: 'Notifications',
    icon: 'bell',
    isActive: (pathname) => pathname === '/notifications',
  },
  {
    to: '/profile',
    label: 'Profile',
    icon: 'user',
    isActive: (pathname) => pathname === '/profile',
  },
];

// ------------------------------------------------------------
// SECTION 2: When the bar is shown
// ------------------------------------------------------------

/** Takes the current web address; returns false on the claim wizard (/claims/<id>/edit), true elsewhere. */
export function tabBarVisible(pathname: string): boolean {
  return !/^\/claims\/[^/]+\/edit\/?$/.test(pathname);
}
