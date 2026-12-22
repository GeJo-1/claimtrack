/**
 * ============================================================
 * FILE: client/src/pages/StaffClaimPage.tsx
 * PURPOSE: TEMPORARY page for one claim, until the full claim workspace is built (Part 5.5).
 * USED BY: client/src/AppRoutes.tsx (at /staff/claims/:id).
 * HOW IT WORKS (plain English): the queue and the dashboard already link to each claim; until the
 *   workspace exists this page says so and offers the way back to the queue. It is replaced in
 *   the next step, so nobody meets a "page not found" in the meantime.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace)
 * ============================================================
 */

import { LinkButton } from '@/components/LinkButton';
import { EmptyState } from '@/components/EmptyState';

export default function StaffClaimPage() {
  return (
    <section>
      <EmptyState
        icon="clipboard"
        title="The claim workspace is coming next"
        description="The queue is ready. The full workspace for a single claim is built in the next step."
        action={
          <LinkButton to="/staff/claims" icon="arrowRight">
            Back to the claims queue
          </LinkButton>
        }
      />
    </section>
  );
}
