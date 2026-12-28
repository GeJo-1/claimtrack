/**
 * ============================================================
 * FILE: shared/src/schemas/users.ts
 * PURPOSE: The rules and shapes for the administrator's "Users" page: creating a staff account, changing a
 *   staff member's role, and what one row of the user list looks like.
 * USED BY: the server (to reject bad requests and to build replies) and the Users page.
 * HOW IT WORKS (plain English): 1) only STAFF roles can be created here; customers register themselves
 *   2) a new account gets a name, an email address, an optional Ghana phone number and a role. The
 *   starting password is NOT chosen by the administrator: the server makes a random one and shows it once
 *   3) a role can only be changed between the three staff roles, never to or from "Customer", because a
 *   customer owns claims and a staff member does not 4) the row type is what the list receives: it has no
 *   password hash and no phone number, only what an administrator needs to manage the account.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (user management); Goal 4 (accountability)
 * ============================================================
 */

import { z } from 'zod';
import type { Role } from '../roles';
import { emailSchema, ghanaPhoneSchema, personNameSchema } from './auth';

// ------------------------------------------------------------
// SECTION 1: Which roles can be handed out here
// ------------------------------------------------------------
export const STAFF_ROLES = [
  'CLAIMS_OFFICER',
  'SUPERVISOR',
  'ADMIN',
] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

/** True when the role is one of the three staff roles. */
export function isStaffRole(role: Role): role is StaffRole {
  return (STAFF_ROLES as readonly Role[]).includes(role);
}

// ------------------------------------------------------------
// SECTION 2: Creating a staff account
// ------------------------------------------------------------
export const createUserSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: emailSchema,
  // An empty box means "no phone number". Staff do not need one.
  phone: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    ghanaPhoneSchema.nullable(),
  ),
  role: z.enum(STAFF_ROLES, { message: 'Choose a role.' }),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

// ------------------------------------------------------------
// SECTION 3: Changing a role
// ------------------------------------------------------------
export const changeRoleSchema = z.object({
  role: z.enum(STAFF_ROLES, { message: 'Choose a role.' }),
});
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;

/** The address parameter for the routes that act on one user. */
export const userIdParamsSchema = z.object({ id: z.string().min(1).max(64) });

// ------------------------------------------------------------
// SECTION 4: What the Users page receives
// ------------------------------------------------------------
export type AdminUserRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: 'ACTIVE' | 'DEACTIVATED';
  createdAt: string;
  lastLoginAt: string | null;
  /** True while the account is locked after too many wrong passwords. */
  locked: boolean;
  /** Claims officers and supervisors only: how many open claims are assigned to them. Null for others. */
  openClaims: number | null;
};

export type UsersResponse = {
  users: AdminUserRow[];
  /** How many accounts exist in total (the list shows at most USER_LIST_LIMIT of them). */
  total: number;
};

/** The most accounts the list returns in one answer. */
export const USER_LIST_LIMIT = 500;

/** What creating an account or resetting a password returns. The password is shown ONCE and never stored. */
export type TemporaryPasswordResponse = {
  user: AdminUserRow;
  temporaryPassword: string;
};
