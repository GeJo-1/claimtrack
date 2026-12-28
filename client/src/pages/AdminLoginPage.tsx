/**
 * ============================================================
 * FILE: client/src/pages/AdminLoginPage.tsx
 * PURPOSE: The sign-in page for administrators.
 * USED BY: client/src/AppRoutes.tsx (at /admin-login).
 * HOW IT WORKS (plain English): the form itself is shared by the three sign-in pages (see
 *   client/src/auth/SignInForm.tsx); this page only says which one it is. It has no public landing page on purpose: the page is not advertised from the main site's menu.
 * RELATED REQUIREMENT: Section 5.1 (login, lockout); Section 4 (roles); Goal 2 (accessible forms)
 * ============================================================
 */

import { SignInForm } from '@/auth/SignInForm';

/** Draws the administrator sign-in page. */
export default function AdminLoginPage() {
  return <SignInForm portal="admin" />;
}
