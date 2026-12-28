/**
 * ============================================================
 * FILE: client/src/AppRoutes.tsx
 * PURPOSE: The map of web addresses to pages.
 * USED BY: client/src/App.tsx (and tests, which draw it inside a pretend router).
 * HOW IT WORKS (plain English): pages are grouped by who may see them.
 *   1) Public pages: anyone, with the marketing header and footer. There is a customer front page ("/")
 *      and a staff portal front page ("/staff-portal"); administrators have no public page.
 *      The privacy notice (/privacy) is public too, in a frame without landing-page section links.
 *   2) Signed-out pages: GuestOnly sends signed-in people away from them. There are three sign-in pages,
 *      one for customers (/login, plus /register), one for claims officers and supervisors (/staff-login)
 *      and one for administrators (/admin-login).
 *   3) Signed-in pages: RequireRole checks the person is signed in, then a second RequireRole
 *      checks their role. These sit inside the app shell (header and navigation).
 *   Supervisor-only pages sit inside the staff group behind one more RequireRole check.
 *   Anything unknown shows the "not found" page. Later steps add routes to each group.
 *
 *   SPEED: the customer "front door" pages (landing, sign in, register, not found) are part of the first
 *   download. The staff portal pages and every signed-in page is its own small download, fetched the first time somebody
 *   opens it ("lazy loading"). So a visitor on the landing page never downloads the supervisor
 *   dashboard, and a customer never downloads the audit log. While a page is arriving, only the
 *   page area shows "Loading", and the header and menu stay where they are.
 * RELATED REQUIREMENT: Section 4 (roles); Section 6.4 (performance)
 * ============================================================
 */

import { lazy, Suspense, type ComponentType } from 'react';
import { Route, Routes } from 'react-router';
import { ROLES } from '@claimtrack/shared';

// ------------------------------------------------------------
// Access control and layouts
// ------------------------------------------------------------
import { GuestOnly, RequireRole } from '@/auth/RouteGuards';
import { AppShell } from '@/layouts/AppShell';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PublicLayout } from '@/layouts/PublicLayout';

// ------------------------------------------------------------
// Pages in the first download: public and signed-out
// (every visitor sees these first, so they are not lazy)
// ------------------------------------------------------------
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import RegisterPage from '@/pages/RegisterPage';

// ------------------------------------------------------------
// SECTION 1: Lazy loading helper
// What it does: turns "how to fetch a page" into a page that fetches itself on first use and
//   shows a short loading note meanwhile.
// Why: the Suspense wrapper sits around the PAGE only (not the whole route table), so the
//   layout around it never disappears while the page arrives.
// ------------------------------------------------------------

/** Shown in the page area while a page's code is on its way. */
function PageLoading() {
  return (
    <div role="status" className="mx-auto max-w-6xl px-4 py-16 text-center text-ink/70 sm:px-6">
      Loading…
    </div>
  );
}

/** Makes a page that is downloaded only when somebody first opens it. */
function lazyPage(load: () => Promise<{ default: ComponentType }>): ComponentType {
  const Page = lazy(load);
  return function LazyPage() {
    return (
      <Suspense fallback={<PageLoading />}>
        <Page />
      </Suspense>
    );
  };
}

// ------------------------------------------------------------
// SECTION 2: Pages fetched on demand
// ------------------------------------------------------------

// Staff portal and administrator front doors (public, but not everyone needs them)
const StaffPortalPage = lazyPage(() => import('@/pages/StaffPortalPage'));
const StaffLoginPage = lazyPage(() => import('@/pages/StaffLoginPage'));
const AdminLoginPage = lazyPage(() => import('@/pages/AdminLoginPage'));

// Public notice, and the profile page every signed-in role has
const PrivacyPage = lazyPage(() => import('@/pages/PrivacyPage'));
const ProfilePage = lazyPage(() => import('@/pages/ProfilePage'));

// Customer
const ClaimDetailPage = lazyPage(() => import('@/pages/ClaimDetailPage'));
const ClaimSubmittedPage = lazyPage(() => import('@/pages/ClaimSubmittedPage'));
const ClaimWizardPage = lazyPage(() => import('@/pages/ClaimWizardPage'));
const MyClaimsPage = lazyPage(() => import('@/pages/MyClaimsPage'));
const StartClaimPage = lazyPage(() => import('@/pages/StartClaimPage'));
const NotificationsPage = lazyPage(() => import('@/pages/NotificationsPage'));

// Staff and administrators
const AdminHomePage = lazyPage(() => import('@/pages/AdminHomePage'));
const AdminUsersPage = lazyPage(() => import('@/pages/AdminUsersPage'));
const AdminClaimTypesPage = lazyPage(() => import('@/pages/AdminClaimTypesPage'));
const AdminSettingsPage = lazyPage(() => import('@/pages/AdminSettingsPage'));
const AssignmentBoardPage = lazyPage(() => import('@/pages/AssignmentBoardPage'));
const ManagementDashboardPage = lazyPage(() => import('@/pages/ManagementDashboardPage'));
const SlaMonitorPage = lazyPage(() => import('@/pages/SlaMonitorPage'));
const InsightsPage = lazyPage(() => import('@/pages/InsightsPage'));
const AuditLogPage = lazyPage(() => import('@/pages/AuditLogPage'));
const ReportsPage = lazyPage(() => import('@/pages/ReportsPage'));
const DecisionApprovalsPage = lazyPage(() => import('@/pages/DecisionApprovalsPage'));
const StaffActivityPage = lazyPage(() => import('@/pages/StaffActivityPage'));
const StaffClaimPage = lazyPage(() => import('@/pages/StaffClaimPage'));
const StaffDocumentPage = lazyPage(() => import('@/pages/StaffDocumentPage'));
const StaffHomePage = lazyPage(() => import('@/pages/StaffHomePage'));
const StaffQueuePage = lazyPage(() => import('@/pages/StaffQueuePage'));

// ------------------------------------------------------------
// SECTION 3: The route table
// ------------------------------------------------------------

/** Draws the page that matches the current web address. */
export function AppRoutes() {
  return (
    <Routes>
      {/* 1. PUBLIC: anyone may see the customer landing page and the staff portal landing page */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
      </Route>
      <Route element={<PublicLayout portal="staff" />}>
        <Route path="/staff-portal" element={<StaffPortalPage />} />
      </Route>
      <Route element={<PublicLayout showSections={false} />}>
        <Route path="/privacy" element={<PrivacyPage />} />
      </Route>

      {/* 2. SIGNED OUT: the three sign-in pages and register (signed-in people are sent to their workspace) */}
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<AuthLayout portal="staff" />}>
          <Route path="/staff-login" element={<StaffLoginPage />} />
        </Route>
        <Route element={<AuthLayout portal="admin" />}>
          <Route path="/admin-login" element={<AdminLoginPage />} />
        </Route>
      </Route>

      {/* 3. SIGNED IN: any role first, then each role's own area, all inside the app shell */}
      <Route element={<RequireRole roles={ROLES} />}>
        <Route element={<AppShell />}>
          {/* Every signed-in role: their own notifications and profile */}
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          {/* Customers: follow a claim from first answer to final decision */}
          <Route element={<RequireRole roles={['CUSTOMER']} />}>
            <Route path="/claims" element={<MyClaimsPage />} />
            <Route path="/claims/new" element={<StartClaimPage />} />
            <Route path="/claims/:id/edit" element={<ClaimWizardPage />} />
            <Route path="/claims/:id/submitted" element={<ClaimSubmittedPage />} />
            <Route path="/claims/:id" element={<ClaimDetailPage />} />
          </Route>

          {/* Staff: claims officers and supervisors */}
          <Route element={<RequireRole roles={['CLAIMS_OFFICER', 'SUPERVISOR']} />}>
            <Route path="/staff" element={<StaffHomePage />} />
            <Route path="/staff/claims" element={<StaffQueuePage />} />
            <Route path="/staff/claims/:id" element={<StaffClaimPage />} />
            <Route path="/staff/claims/:id/documents/:documentId" element={<StaffDocumentPage />} />
            <Route path="/staff/activity" element={<StaffActivityPage />} />

            {/* Supervisors only: give final answers and hand claims to officers */}
            <Route element={<RequireRole roles={['SUPERVISOR']} />}>
              <Route path="/staff/approvals" element={<DecisionApprovalsPage />} />
              <Route path="/staff/assignments" element={<AssignmentBoardPage />} />
            </Route>
          </Route>

          {/* Management: the dashboard is one shared view for supervisors and administrators */}
          <Route element={<RequireRole roles={['SUPERVISOR', 'ADMIN']} />}>
            <Route path="/manage" element={<ManagementDashboardPage />} />
            <Route path="/manage/sla" element={<SlaMonitorPage />} />
            <Route path="/manage/insights" element={<InsightsPage />} />
            <Route path="/manage/audit" element={<AuditLogPage />} />
            <Route path="/manage/reports" element={<ReportsPage />} />
          </Route>

          {/* Administrators */}
          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="/admin" element={<AdminHomePage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/claim-types" element={<AdminClaimTypesPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
          </Route>
        </Route>
      </Route>

      {/* 4. EVERYTHING ELSE */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
