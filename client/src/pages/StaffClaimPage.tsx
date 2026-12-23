/**
 * ============================================================
 * FILE: client/src/pages/StaffClaimPage.tsx
 * PURPOSE: The claim workspace: everything a claims officer or supervisor needs on one claim.
 * USED BY: client/src/AppRoutes.tsx (at /staff/claims/:id).
 * HOW IT WORKS (plain English): 1) loads the claim's full workspace from the server (details,
 *   customer, documents and checklist, history, requests, notes, decisions and, for supervisors, the audit
 *   log) 2) on a wide screen the facts are on the left and the things to DO are on the right; on a
 *   phone the actions come first, then the facts 3) every action (take, change status, ask for
 *   information, add a note, recommend, decide) reloads the page's data so what you see is always what
 *   the server holds 4) friendly loading, "not found" and error states.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace); Goal 1 (traceability); Goal 4 (accountability)
 * ============================================================
 */

import { useParams } from 'react-router';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { ActionsPanel } from '@/staff/workspace/ActionsPanel';
import { ActivityPanel, AuditPanel } from '@/staff/workspace/ActivityPanel';
import { ClaimHeader } from '@/staff/workspace/ClaimHeader';
import { DocumentsPanel } from '@/staff/workspace/DocumentsPanel';
import { NotesPanel } from '@/staff/workspace/NotesPanel';
import { DecisionsPanel, InformationRequestsPanel } from '@/staff/workspace/RecordsPanels';
import { CustomerPanel, DetailsPanel } from '@/staff/workspace/SummaryPanels';
import type { WorkspaceClaim } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: The page
// ------------------------------------------------------------
export default function StaffClaimPage() {
  const { id = '' } = useParams();
  const workspace = useStaffData<{ claim: WorkspaceClaim }>(`/staff/claims/${id}`);
  const claim = workspace.data?.claim;

  if (claim === undefined) {
    if (workspace.loading)
      return (
        <section role="status" aria-label="Loading the claim" className="grid gap-4">
          <Skeleton className="h-24" />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Skeleton className="h-96" />
            <Skeleton className="h-64" />
          </div>
        </section>
      );

    return workspace.error?.status === 404 ? (
      <EmptyState
        icon="search"
        title="We could not find that claim"
        description="It may have been removed, or the link may be wrong."
        action={
          <LinkButton to="/staff/claims" icon="arrowRight">
            Back to the claims queue
          </LinkButton>
        }
      />
    ) : (
      <ErrorState onRetry={workspace.reload} />
    );
  }

  const changed = workspace.reload;

  return (
    <section className={workspace.loading ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
      <ClaimHeader claim={claim} onChanged={changed} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* The facts (second on phones, left on wide screens) */}
        <div className="order-2 grid gap-6 lg:order-1">
          <DetailsPanel claim={claim} />
          <CustomerPanel claim={claim} />
          <DocumentsPanel claim={claim} />
          <ActivityPanel claim={claim} />
        </div>

        {/* The things to do (first on phones, right on wide screens) */}
        <div className="order-1 grid gap-6 lg:order-2">
          <ActionsPanel claim={claim} onChanged={changed} />
          <InformationRequestsPanel claim={claim} />
          <DecisionsPanel claim={claim} />
          <NotesPanel claim={claim} onChanged={changed} />
          <AuditPanel claim={claim} />
        </div>
      </div>
    </section>
  );
}
