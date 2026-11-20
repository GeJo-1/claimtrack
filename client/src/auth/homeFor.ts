/**
 * ============================================================
 * FILE: client/src/auth/homeFor.ts
 * PURPOSE: Says which page each role lands on after signing in.
 * USED BY: the route guards, the app shell and the home redirect.
 * HOW IT WORKS (plain English): a plain lookup from role to web address.
 * RELATED REQUIREMENT: Section 4 (roles)
 * ============================================================
 */

import type { Role } from '@claimtrack/shared';

const HOME: Record<Role, string> = {
  CUSTOMER: '/claims',
  CLAIMS_OFFICER: '/staff',
  SUPERVISOR: '/staff',
  ADMIN: '/admin',
};

/** Takes a role; returns the web address of that role's home page. */
export function homeFor(role: Role): string {
  return HOME[role];
}
