/**
 * ============================================================
 * FILE: client/src/pages/ForbiddenPage.tsx
 * PURPOSE: Shown when someone opens a page that is not for their role.
 * USED BY: client/src/auth/RouteGuards.tsx
 * HOW IT WORKS (plain English): explains kindly and offers a button to their own home page.
 *   (The server would refuse the data anyway; this just avoids a confusing empty screen.)
 * RELATED REQUIREMENT: Section 4 (roles); Section 6.1 (error states)
 * ============================================================
 */

import { useNavigate } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { homeFor } from '@/auth/homeFor';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';

/** Draws the "not for your role" message. */
export default function ForbiddenPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <section className="mx-auto max-w-lg py-16 text-center">
      <Icon name="shield" size={56} weight="duotone" className="mx-auto text-brand" />
      <h1 className="mt-4 text-h2">This page is not for your role</h1>
      <p className="mt-2 text-ink/70">
        Your account does not have access to this part of ClaimTrack. If you think this is a
        mistake, please speak to your administrator.
      </p>
      <Button className="mt-6" onClick={() => navigate(user ? homeFor(user.role) : '/')}>
        Go to my home page
      </Button>
    </section>
  );
}
