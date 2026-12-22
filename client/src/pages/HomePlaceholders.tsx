/**
 * ============================================================
 * FILE: client/src/pages/HomePlaceholders.tsx
 * PURPOSE: TEMPORARY home page for the administrator, until the real one is built.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): greets the administrator and says what is coming. The customer
 *   home is MyClaimsPage and the staff home is StaffHomePage (the work dashboard); this last
 *   placeholder is replaced when the administration pages are built.
 * RELATED REQUIREMENT: Section 4 (roles)
 * ============================================================
 */

import { useAuth } from '@/auth/AuthContext';

/** Administrator home. */
export function AdminHomePage() {
  const { user } = useAuth();
  return (
    <section>
      <h1 className="text-h1">Administration</h1>
      <div className="mt-4 grid gap-4">
        <p className="text-ink/70">
          Signed in as {user?.firstName}. User management, settings and the audit log are built in a
          later step. Administrators never see claim contents.
        </p>
      </div>
    </section>
  );
}
