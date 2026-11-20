/**
 * ============================================================
 * FILE: client/src/auth/RouteGuards.tsx
 * PURPOSE: Decides who may see which pages.
 * USED BY: client/src/AppRoutes.tsx
 * HOW IT WORKS (plain English): 1) GuestOnly: signed-in people are sent to their home page
 *   (or the page they were trying to reach) 2) RequireRole: signed-out people are sent to
 *   sign in, and people with the wrong role see a clear "not for your role" screen 3) while
 *   we are still asking the server who the person is, a small loader shows.
 *   IMPORTANT: this is only kindness. The SERVER checks the role on every request; hiding a
 *   page here never replaces that.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (authorisation)
 * ============================================================
 */

import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@claimtrack/shared';
import ForbiddenPage from '@/pages/ForbiddenPage';
import { useAuth } from './AuthContext';
import { homeFor } from './homeFor';

// ------------------------------------------------------------
// SECTION 1: Loader
// ------------------------------------------------------------

/** A calm full-page loader, announced to screen readers. */
export function FullPageLoader() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <div className="thread-loader" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

// ------------------------------------------------------------
// SECTION 2: The guards
// ------------------------------------------------------------
function savedDestination(state: unknown): string | null {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') ? from : null;
}

/** "/" sends people to the right place. */
export function RootRedirect() {
  const { status, user } = useAuth();
  if (status === 'loading') return <FullPageLoader />;
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}

/** Pages for signed-out people (sign in, register). */
export function GuestOnly() {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (user) {
    const home = homeFor(user.role);
    const saved = savedDestination(location.state);
    // Go back to the page they wanted, but only if it belongs to their own area.
    return <Navigate to={saved !== null && saved.startsWith(home) ? saved : home} replace />;
  }
  return <Outlet />;
}

/** Pages for signed-in people with one of the listed roles. */
export function RequireRole({ roles }: { roles: readonly Role[] }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!roles.includes(user.role)) return <ForbiddenPage />;
  return <Outlet />;
}
