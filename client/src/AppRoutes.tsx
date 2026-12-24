/**
 * ============================================================
 * FILE: client/src/AppRoutes.tsx
 * PURPOSE: The map of web addresses to pages.
 * USED BY: client/src/App.tsx (and tests, which draw it inside a pretend router).
 * HOW IT WORKS (plain English): pages are grouped by who may see them.
 *   1) Public pages: anyone, with the marketing header and footer.
 *   2) Signed-out pages (sign in, register): GuestOnly sends signed-in people away from them.
 *   3) Signed-in pages: RequireRole checks the person is signed in, then a second RequireRole
 *      checks their role. These sit inside the app shell (header and navigation).
 *   Supervisor-only pages sit inside the staff group behind one more RequireRole check.
 *   Anything unknown shows the "not found" page. Later steps add routes to each group.
 * RELATED REQUIREMENT: Section 4 (roles)
 * ============================================================
 */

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
// Pages: public and signed-out
// ------------------------------------------------------------
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import RegisterPage from '@/pages/RegisterPage';

// ------------------------------------------------------------
// Pages: customer
// ------------------------------------------------------------
import ClaimDetailPage from '@/pages/ClaimDetailPage';
import ClaimSubmittedPage from '@/pages/ClaimSubmittedPage';
import ClaimWizardPage from '@/pages/ClaimWizardPage';
import MyClaimsPage from '@/pages/MyClaimsPage';
import StartClaimPage from '@/pages/StartClaimPage';
import NotificationsPage from '@/pages/NotificationsPage';

// ------------------------------------------------------------
// Pages: staff and admin
// ------------------------------------------------------------
import { AdminHomePage } from '@/pages/HomePlaceholders';
import AssignmentBoardPage from '@/pages/AssignmentBoardPage';
import ManagementDashboardPage from '@/pages/ManagementDashboardPage';
import SlaMonitorPage from '@/pages/SlaMonitorPage';
import InsightsPage from '@/pages/InsightsPage';
import AuditLogPage from '@/pages/AuditLogPage';
import ReportsPage from '@/pages/ReportsPage';
import DecisionApprovalsPage from '@/pages/DecisionApprovalsPage';
import StaffActivityPage from '@/pages/StaffActivityPage';
import StaffClaimPage from '@/pages/StaffClaimPage';
import StaffDocumentPage from '@/pages/StaffDocumentPage';
import StaffHomePage from '@/pages/StaffHomePage';
import StaffQueuePage from '@/pages/StaffQueuePage';

// ------------------------------------------------------------
// Pages: development only
// ------------------------------------------------------------
import DesignGallery from '@/pages/DesignGallery';

/** Draws the page that matches the current web address. */
export function AppRoutes() {
  return (
    <Routes>
      {/* 1. PUBLIC: anyone may see the landing page */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
      </Route>

      {/* 2. SIGNED OUT: sign in and register (signed-in people are sent to their workspace) */}
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>

      {/* 3. SIGNED IN: any role first, then each role's own area, all inside the app shell */}
      <Route element={<RequireRole roles={ROLES} />}>
        <Route element={<AppShell />}>
          {/* Every signed-in role: their own notifications */}
          <Route path="/notifications" element={<NotificationsPage />} />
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
          </Route>
        </Route>
      </Route>

      {/* 4. DEVELOPMENT ONLY: the design gallery from Stage 1 (removed before hand-over) */}
      {import.meta.env.DEV ? <Route path="/design" element={<DesignGallery />} /> : null}

      {/* 5. EVERYTHING ELSE */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
