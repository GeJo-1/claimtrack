/**
 * ============================================================
 * FILE: client/src/AppRoutes.tsx
 * PURPOSE: The map of web addresses to pages.
 * USED BY: client/src/App.tsx (and tests, which draw it inside a pretend router).
 * HOW IT WORKS (plain English): pages are grouped by who may see them. Signed-out pages sit
 *   under GuestOnly; signed-in pages sit under RequireRole, inside the app shell (header and
 *   navigation). Later steps add routes to each group.
 * RELATED REQUIREMENT: Section 4 (roles)
 * ============================================================
 */

import { Route, Routes } from 'react-router';
import { ROLES } from '@claimtrack/shared';
import { GuestOnly, RequireRole } from '@/auth/RouteGuards';
import { AppShell } from '@/layouts/AppShell';
import { AuthLayout } from '@/layouts/AuthLayout';
import DesignGallery from '@/pages/DesignGallery';
import { AdminHomePage, CustomerHomePage, StaffHomePage } from '@/pages/HomePlaceholders';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import RegisterPage from '@/pages/RegisterPage';
import { PublicLayout } from '@/layouts/PublicLayout';
import LandingPage from '@/pages/LandingPage';
import ClaimWizardPage from '@/pages/ClaimWizardPage';
import StartClaimPage from '@/pages/StartClaimPage';
import ClaimSubmittedPage from '@/pages/ClaimSubmittedPage';

/** Draws the page that matches the current web address. */
export function AppRoutes() {
  return (
    <Routes>
      {/* Public: the landing page */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
      </Route>

      {/* Signed-out people */}
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>

      {/* Signed-in people: any role first, then the role's own area */}
      <Route element={<RequireRole roles={ROLES} />}>
        <Route element={<AppShell />}>
          <Route element={<RequireRole roles={['CUSTOMER']} />}>
            <Route path="/claims" element={<CustomerHomePage />} />
            <Route path="/claims/new" element={<StartClaimPage />} />
            <Route path="/claims/:id/edit" element={<ClaimWizardPage />} />
            <Route path="/claims/:id/submitted" element={<ClaimSubmittedPage />} />
          </Route>

          <Route element={<RequireRole roles={['CLAIMS_OFFICER', 'SUPERVISOR']} />}>
            <Route path="/staff" element={<StaffHomePage />} />
          </Route>

          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="/admin" element={<AdminHomePage />} />
          </Route>
        </Route>
      </Route>

      {/* Development only: the design gallery from Stage 1 (removed before hand-over) */}
      {import.meta.env.DEV ? <Route path="/design" element={<DesignGallery />} /> : null}

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
