/**
 * ============================================================
 * FILE: client/src/pages/LoginPage.tsx
 * PURPOSE: The CUSTOMER sign-in page.
 * USED BY: client/src/AppRoutes.tsx (at /login).
 * HOW IT WORKS (plain English): the form itself is shared by the three sign-in pages (see
 *   client/src/auth/SignInForm.tsx); this page only says which one it is. Customers can also create an account from here.
 * RELATED REQUIREMENT: Section 5.1 (login, lockout); Section 4 (roles); Goal 2 (accessible forms)
 * ============================================================
 */

import { SignInForm } from '@/auth/SignInForm';

/** Draws the customer sign-in page. */
export default function LoginPage() {
  return <SignInForm portal="customer" />;
}
