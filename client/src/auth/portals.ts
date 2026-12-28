/**
 * ============================================================
 * FILE: client/src/auth/portals.ts
 * PURPOSE: Describes the three "front doors" of the website: customer, staff and administrator.
 * USED BY: SignInForm, AuthLayout, PublicLayout and the route guards.
 * HOW IT WORKS (plain English): 1) each portal has its own sign-in page, and customers and staff also have
 *   a landing page (administrators deliberately have none: their sign-in page is not advertised)
 *   2) this file holds the words, links and demo accounts for each door in ONE place, so the pages stay
 *   thin 3) loginPathFor() says which sign-in page to send a signed-out visitor to, from the address they
 *   tried to open (staff areas go to the staff page, administration to the administrator page).
 *   The SERVER also checks which door was used (see server/src/auth/login.ts); this file is only the
 *   friendly side of that.
 * RELATED REQUIREMENT: Section 4 (roles); Goal 2 (accessibility); Section 5.1 (authentication)
 * ============================================================
 */

import { PORTAL_ROLES, PORTALS, type Portal, type Role } from '@claimtrack/shared';
import { brand } from '@/brand.config';
import type { IconName } from '@/components/Icon';

// ------------------------------------------------------------
// SECTION 1: The description of each portal
// ------------------------------------------------------------
export type PortalPage = {
  portal: Portal;
  /** Used in sentences, for example "Staff". */
  name: string;
  /** The link text that leads to this sign-in page. */
  signInLabel: string;
  loginPath: string;
  /** Where the public landing page lives, or null when the portal has none. */
  landingPath: string | null;
  /** The main heading on the sign-in page. */
  heading: string;
  intro: string;
  /** Shown above the links to the other sign-in pages, for example "Staff or administrator?". */
  otherPagesPrefix: string;
  /** A small label above the tagline on wide screens (customers do not need one). */
  badge: string | null;
  tagline: string;
  /** Only things the system really does. */
  promises: { icon: IconName; text: string }[];
  /** Demo accounts for the shortcut buttons (the email only is filled in, never the password). */
  demoAccounts: { label: string; email: string }[];
};

export const PORTAL_PAGES: Record<Portal, PortalPage> = {
  customer: {
    portal: 'customer',
    name: 'Customer',
    signInLabel: 'Customer sign-in',
    loginPath: '/login',
    landingPath: '/',
    heading: 'Sign in',
    intro: 'Welcome back. Sign in to follow your claims.',
    otherPagesPrefix: 'Staff or administrator?',
    badge: null,
    tagline: brand.tagline,
    promises: [
      { icon: 'clipboard', text: 'Every claim gets a reference number you can follow.' },
      { icon: 'clock', text: 'See where your claim is and what happens next.' },
      { icon: 'shield', text: 'Your information is protected, and every access is recorded.' },
    ],
    demoAccounts: [{ label: 'Customer', email: 'kojo.appiah@claimtrack.demo' }],
  },
  staff: {
    portal: 'staff',
    name: 'Staff',
    signInLabel: 'Staff sign-in',
    loginPath: '/staff-login',
    landingPath: '/staff-portal',
    heading: 'Staff sign-in',
    intro: 'For claims officers and supervisors. Your account is created by an administrator.',
    otherPagesPrefix: 'Not staff?',
    badge: 'Claims staff portal',
    tagline: 'Work every claim, on the record.',
    promises: [
      {
        icon: 'clipboard',
        text: 'Take claims, ask for information, add notes and recommend decisions.',
      },
      { icon: 'clock', text: 'Supervisors watch deadlines and see where claims slow down.' },
      { icon: 'shield', text: 'Every action you take is recorded in the audit log.' },
    ],
    demoAccounts: [
      { label: 'Claims officer', email: 'kofi.asante@claimtrack.demo' },
      { label: 'Supervisor', email: 'kwame.boateng@claimtrack.demo' },
    ],
  },
  admin: {
    portal: 'admin',
    name: 'Administrator',
    signInLabel: 'Administrator sign-in',
    loginPath: '/admin-login',
    landingPath: null,
    heading: 'Administrator sign-in',
    intro: 'For system administrators only.',
    otherPagesPrefix: 'Not an administrator?',
    badge: 'Administration',
    tagline: 'Keep the system in good order.',
    promises: [
      { icon: 'clipboard', text: 'Review the audit log of every action in the system.' },
      { icon: 'dashboard', text: 'See how claims are moving across the whole system.' },
      { icon: 'shield', text: 'Administrators never see the contents of a claim.' },
    ],
    demoAccounts: [{ label: 'Administrator', email: 'efua.owusu@claimtrack.demo' }],
  },
};

/** The three portals in the order they are listed in links: customer, staff, administrator. */
export const PORTAL_ORDER: readonly Portal[] = PORTALS;

// ------------------------------------------------------------
// SECTION 2: Finding the right door
// ------------------------------------------------------------

/** Takes a role; returns the portal that role signs in through. */
export function portalForRole(role: Role): Portal {
  return PORTALS.find((portal) => PORTAL_ROLES[portal].includes(role)) ?? 'customer';
}

/** Takes the address a signed-out visitor tried to open; returns the sign-in page to send them to. */
export function loginPathFor(pathname: string): string {
  if (/^\/admin(\/|$)/.test(pathname)) return PORTAL_PAGES.admin.loginPath;
  // "/manage" is shared by supervisors and administrators; supervisors are the usual visitors.
  if (/^\/(staff|manage)(\/|$)/.test(pathname)) return PORTAL_PAGES.staff.loginPath;
  return PORTAL_PAGES.customer.loginPath;
}
