/**
 * ============================================================
 * FILE: shared/src/schemas/auth.ts
 * PURPOSE: The rules for logging in and registering, written ONCE with Zod.
 * USED BY: the server (to reject bad requests) and the client (to guide the user).
 * HOW IT WORKS (plain English): 1) each schema describes what valid input looks like
 *   2) it also cleans input: trims spaces, lower-cases emails, turns phone numbers
 *   into one standard form 3) anything not listed in a schema is dropped, which
 *   stops a user from sneaking in extra fields such as "role" 4) there are three sign-in pages
 *   ("portals": customer, staff, administrator); a sign-in says which page it came from, and the
 *   server refuses a person who uses the wrong page.
 * RELATED REQUIREMENT: Section 5.1 (validate all input); Act 843 (consent captured at sign-up)
 * ============================================================
 */

import { z } from 'zod';
import type { Role } from '../roles';

// ------------------------------------------------------------
// SECTION 1: Password policy
// What it does: length and basic strength rules for NEW passwords.
// Why: length matters more than odd symbols. A small blocklist stops the most obvious
//      choices. (A production system would check a large breached-password list.)
// ------------------------------------------------------------
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128; // an upper limit stops absurdly long inputs from slowing the server

const COMMON_PASSWORDS = [
  'password123',
  'password1234',
  '1234567890',
  'qwertyuiop',
  'welcome123',
  'ghana12345',
  'claimtrack1',
];

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use no more than ${PASSWORD_MAX_LENGTH} characters.`)
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    'Include at least one letter and one number.',
  )
  .refine(
    (value) => !COMMON_PASSWORDS.includes(value.toLowerCase()),
    'That password is too common. Please choose another.',
  );

// ------------------------------------------------------------
// SECTION 2: Small reusable pieces
// ------------------------------------------------------------
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'That email address is too long.')
  .email('Enter a valid email address.');

const nameSchema = z
  .string()
  .trim()
  .min(1, 'This field is required.')
  .max(60, 'Use no more than 60 characters.')
  .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, 'Use letters only.');

/** The same name rule, shared with the profile page. */
export const personNameSchema = nameSchema;

/** Accepts 024 123 4567 or +233 24 123 4567; always returns +233241234567. */
export const ghanaPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, ''))
  .refine(
    (value) => /^(?:\+233|0)\d{9}$/.test(value),
    'Enter a valid Ghana phone number, like 024 123 4567.',
  )
  .transform((value) => (value.startsWith('0') ? `+233${value.slice(1)}` : value));

// ------------------------------------------------------------
// SECTION 3: The three sign-in pages ("portals") and who belongs to each
// What it does: names the pages and says which roles may use each one.
// Why: customers, claims staff and administrators each have their own page. The server uses this
//      table to refuse, for example, a customer who types their (correct) password on the staff page.
// ------------------------------------------------------------
export const PORTALS = ['customer', 'staff', 'admin'] as const;
export type Portal = (typeof PORTALS)[number];

export const PORTAL_ROLES: Record<Portal, readonly Role[]> = {
  customer: ['CUSTOMER'],
  staff: ['CLAIMS_OFFICER', 'SUPERVISOR'],
  admin: ['ADMIN'],
};

// ------------------------------------------------------------
// SECTION 3b: Login
// What it does: checks the shape of a login attempt.
// Why: the login password is NOT checked against the new-password policy. Old
//      passwords must still work, and we never hint at what a valid password looks like.
//      "portal" is optional so older callers (tests, scripts) keep working; the website always sends it.
// ------------------------------------------------------------
export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(PASSWORD_MAX_LENGTH, 'That password is too long.'),
  portal: z.enum(PORTALS).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ------------------------------------------------------------
// SECTION 4: Customer self-registration
// What it does: staff accounts are created by the administrator, so only customers register here.
// Why: the privacy notice must be accepted (Act 843: we record that the person consented).
// ------------------------------------------------------------
export const registerSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    phone: ghanaPhoneSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptPrivacyNotice: z
      .boolean()
      .refine(
        (value) => value === true,
        'You must accept the privacy notice to create an account.',
      ),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
export type RegisterInput = z.infer<typeof registerSchema>;

// ------------------------------------------------------------
// SECTION 5: What the API returns about a signed-in person
// What it does: the shape of the answer to login and "who am I".
// Why: the website and the server share one definition. Note there is no password hash here.
// ------------------------------------------------------------
export type AuthUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
};

export type SessionPayload = {
  user: AuthUser;
  /** The CSRF token the website must send on every action that changes data. */
  csrfToken: string;
};
