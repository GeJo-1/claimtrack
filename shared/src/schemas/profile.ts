/**
 * ============================================================
 * FILE: shared/src/schemas/profile.ts
 * PURPOSE: The rules for the profile page: changing your name and phone, and changing your password.
 * USED BY: the server (to reject bad requests) and the profile page (to guide the person).
 * HOW IT WORKS (plain English): 1) the profile form accepts a first name, a last name and a Ghana phone
 *   number (left empty it means "none", which the server only allows for staff: customers must keep
 *   one) 2) the email and the role are NOT in this schema, so they can never be changed from here, even
 *   by a forged request (anything not listed is dropped) 3) changing a password needs the CURRENT
 *   password, a new one that passes the usual password rules, the same new password typed twice, and a new
 *   password that differs from the old one.
 * RELATED REQUIREMENT: Section 5.1 (validate all input; password rules); Act 843 (people can correct their details)
 * ============================================================
 */

import { z } from 'zod';
import type { Role } from '../roles';
import { ghanaPhoneSchema, PASSWORD_MAX_LENGTH, passwordSchema, personNameSchema } from './auth';

// ------------------------------------------------------------
// SECTION 1: Name and phone
// ------------------------------------------------------------
export const profileSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  // An empty box means "no phone number" (null). The server refuses that for customers.
  phone: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    ghanaPhoneSchema.nullable(),
  ),
});
export type ProfileInput = z.infer<typeof profileSchema>;

// ------------------------------------------------------------
// SECTION 2: Changing the password
// ------------------------------------------------------------
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Enter your current password.')
      .max(PASSWORD_MAX_LENGTH, 'That password is too long.'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Choose a password that is different from your current one.',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ------------------------------------------------------------
// SECTION 3: What the profile page receives
// ------------------------------------------------------------
export type ProfileData = {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  phone: string | null;
  /** Customers only: when they accepted the privacy notice, and which version (Act 843). */
  consent: { acceptedAt: string; version: string } | null;
};
