/**
 * ============================================================
 * FILE: shared/src/roles.ts
 * PURPOSE: The four user roles and their display names, defined ONCE.
 * USED BY: the server (access checks) and the client (menus, labels).
 * HOW IT WORKS (plain English): 1) ROLES is the complete list of allowed roles
 *   2) the Role type means "one of those four words" so a typo such as
 *   "SUPERVISER" becomes a code error instead of a hidden bug
 *   3) ROLE_LABELS gives friendly names for screens.
 * RELATED REQUIREMENT: Section 4: Users, roles and permissions
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The roles
// ------------------------------------------------------------
export const ROLES = ['CUSTOMER', 'CLAIMS_OFFICER', 'SUPERVISOR', 'ADMIN'] as const;

export type Role = (typeof ROLES)[number];

// ------------------------------------------------------------
// SECTION 2: Friendly names for the screens
// ------------------------------------------------------------
export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: 'Customer',
  CLAIMS_OFFICER: 'Claims Officer',
  SUPERVISOR: 'Supervisor',
  ADMIN: 'Administrator',
};
