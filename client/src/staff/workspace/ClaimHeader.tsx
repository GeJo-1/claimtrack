/**
 * ============================================================
 * FILE: client/src/staff/workspace/ClaimHeader.tsx
 * PURPOSE: The top of the claim workspace: reference, type, status, priority and who handles it.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): shows the claim's reference number large, its status and priority,
 *   the date it was submitted, and the officer handling it. If nobody handles it yet and this person
 *   may take it, a "Take" button appears here.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace); Goal 1 (traceability)
 * ============================================================
 */

import { Link } from 'react-router';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/StatusPill';
import { formatDate } from '@/lib/format';
import { SlaBadge } from '@/sla/SlaBadge';
import { fullName } from '../format';
import { PriorityTag } from '../PriorityTag';
import { TakeButton } from '../TakeButton';
import type { WorkspaceClaim } from '../types';

export function ClaimHeader({
  claim,
  onChanged,
}: {
  claim: WorkspaceClaim;
  onChanged: () => void;
}) {
  return (
    <header className="mb-6">
      <Link
        to="/staff/claims"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand underline-offset-2 hover:underline"
      >
        <Icon name="arrowRight" size={16} className="rotate-180" />
        Claims queue
      </Link>

      <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{claim.claimType.name}</p>
          <h1 className="tabular font-mono text-h1 break-all">
            {claim.reference ?? 'No reference'}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={claim.status} />
            <PriorityTag priority={claim.priority} />
            {claim.submittedAt ? (
              <span className="text-sm text-ink/70">Submitted {formatDate(claim.submittedAt)}</span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-stretch gap-3">
          {claim.sla ? (
            <div className="ct-surface rounded-card px-4 py-3 shadow-rest">
              <p className="eyebrow mb-1">NIC deadline</p>
              <SlaBadge clock={claim.sla} />
            </div>
          ) : null}
          <div className="ct-surface flex items-center gap-4 rounded-card px-4 py-3 shadow-rest">
            <div>
              <p className="eyebrow">Handled by</p>
              {claim.assignedOfficer ? (
                <p className="font-semibold">{fullName(claim.assignedOfficer)}</p>
              ) : (
                <p className="font-semibold text-ink/70 italic">Unassigned</p>
              )}
            </div>
            {claim.actions.canTake ? (
              <TakeButton claimId={claim.id} reference={claim.reference} onDone={onChanged} />
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
