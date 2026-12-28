/**
 * ============================================================
 * FILE: client/src/pages/StaffLoginPage.tsx
 * PURPOSE: The sign-in page for claims officers and supervisors.
 * USED BY: client/src/AppRoutes.tsx (at /staff-login).
 * HOW IT WORKS (plain English): the form itself is shared by the three sign-in pages (see
 *   client/src/auth/SignInForm.tsx); this page only says which one it is. There is no "create account" here: staff accounts are created by an administrator.
 * RELATED REQUIREMENT: Section 5.1 (login, lockout); Section 4 (roles); Goal 2 (accessible forms)
 * ============================================================
 */

import { SignInForm } from '@/auth/SignInForm';

/** Draws the staff sign-in page. */
export default function StaffLoginPage() {
  return <SignInForm portal="staff" />;
}
