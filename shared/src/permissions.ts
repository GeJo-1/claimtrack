/**
 * ============================================================
 * FILE: shared/src/permissions.ts
 * PURPOSE: The permission matrix: exactly what each role is allowed to do.
 * USED BY: the server (to enforce), the website (to show or hide buttons), the tests and the README.
 * HOW IT WORKS (plain English): 1) a permission is a short name for one power, such as
 *   "decision:resolve" 2) each role is given a list of permissions 3) can(role, permission)
 *   answers yes or no. Nothing else in the system decides who may do what.
 *   Least privilege: a role gets only what its job needs.
 * RELATED REQUIREMENT: Section 5.2 (role-based access); Goal 4 (accountability)
 * ============================================================
 */

import type { Role } from './roles';

// ------------------------------------------------------------
// SECTION 1: Every permission in the system
// ------------------------------------------------------------
export const PERMISSIONS = [
  // Customer powers (their own claims only)
  'claim:create',
  'claim:view:own',
  'claim:edit:own-draft',
  'document:upload:own',
  'info:respond',
  // Staff powers
  'claim:view:any',
  'claim:take',
  'claim:advance',
  'note:add',
  'info:request',
  'decision:recommend',
  'settlement:record',
  // Supervisor powers
  'claim:assign',
  'decision:resolve',
  // Oversight and administration
  'dashboard:view',
  'audit:view',
  'user:manage',
  'settings:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

// ------------------------------------------------------------
// SECTION 2: The matrix
// ------------------------------------------------------------
const OFFICER_POWERS: readonly Permission[] = [
  'claim:view:any',
  'claim:take',
  'claim:advance',
  'note:add',
  'info:request',
  'decision:recommend',
  'settlement:record',
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  CUSTOMER: [
    'claim:create',
    'claim:view:own',
    'claim:edit:own-draft',
    'document:upload:own',
    'info:respond',
  ],
  CLAIMS_OFFICER: OFFICER_POWERS,
  SUPERVISOR: [
    ...OFFICER_POWERS,
    'claim:assign',
    'decision:resolve',
    'dashboard:view',
    'audit:view',
  ],
  // The administrator runs the system but cannot see or change claim contents.
  ADMIN: ['dashboard:view', 'audit:view', 'user:manage', 'settings:manage'],
};

// ------------------------------------------------------------
// SECTION 3: The question
// ------------------------------------------------------------
/** Takes a role and a permission; returns true if that role has it. */
export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
