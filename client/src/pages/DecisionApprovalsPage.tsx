/**
 * ============================================================
 * FILE: client/src/pages/DecisionApprovalsPage.tsx
 * PURPOSE: The supervisor's list of recommendations that are waiting for a final answer.
 * USED BY: client/src/AppRoutes.tsx (at /staff/approvals, supervisors only).
 * HOW IT WORKS (plain English): 1) asks the server for every claim whose officer has recommended
 *   approving or declining but nobody has answered yet, longest wait first 2) each row shows the
 *   claim, the customer, the amount, who recommended what, how long it has waited and the start of
 *   the officer's reason 3) "Review and decide" opens the claim workspace, where the supervisor
 *   reads everything and gives the final answer with a reason; this page never decides anything
 *   itself, so nothing can be approved by accident from a list 4) when the list is empty it says
 *   so calmly.
 * RELATED REQUIREMENT: Section 5.3 and 7F (supervisor confirms or overrides recommendations);
 *   Goal 4 (accountability: every final answer is made by a named supervisor)
 * ============================================================
 */

import { Link } from 'react-router';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { cn } from '@/lib/cn';
import { formatGhs } from '@/lib/format';
import { ageLabel, fullName } from '@/staff/format';
import { PriorityTag } from '@/staff/PriorityTag';
import type { ApprovalItem, ApprovalsResponse } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Words for the officer's recommendation
// Why: the meaning is carried by the WORDS, never by colour alone.
// ------------------------------------------------------------
const RECOMMENDATION_WORDS: Record<ApprovalItem['recommendation'], string> = {
  APPROVE: 'Recommends approval',
  DECLINE: 'Recommends decline',
};

// ------------------------------------------------------------
// SECTION 2: One waiting recommendation
// ------------------------------------------------------------
function ApprovalRow({ item }: { item: ApprovalItem }) {
  const { claim } = item;
  const reference = claim.reference ?? 'No reference';

  return (
    <li>
      <Card className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link
              to={`/staff/claims/${claim.id}`}
              className="tabular font-mono text-h3 font-semibold text-brand underline-offset-2 hover:underline"
            >
              {reference}
            </Link>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold',
                item.recommendation === 'APPROVE'
                  ? 'bg-brand/10 text-brand'
                  : 'bg-danger/10 text-danger',
              )}
            >
              {RECOMMENDATION_WORDS[item.recommendation]}
            </span>
            <PriorityTag priority={claim.priority} />
          </div>

          <p className="mt-1 text-ink/70">
            {fullName(claim.customer)} · {claim.claimType.name}
            {claim.estimatedLossGhs ? ` · ${formatGhs(claim.estimatedLossGhs)}` : ''}
          </p>

          <p className="mt-3 line-clamp-2 wrap-break-word">
            <span className="font-semibold">{fullName(item.recommendedBy)}:</span>{' '}
            {item.recommendationReason}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 lg:flex-col lg:items-end">
          <p className="text-sm text-ink/70">
            Waiting{' '}
            <span className="tabular font-semibold text-ink">{ageLabel(item.waitingDays)}</span>
          </p>
          <LinkButton
            to={`/staff/claims/${claim.id}`}
            icon="seal"
            aria-label={`Review and decide ${reference}`}
          >
            Review and decide
          </LinkButton>
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------
export default function DecisionApprovalsPage() {
  const { data, error, reload } = useStaffData<ApprovalsResponse>('/staff/approvals');

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Supervisor</p>
          <h1 className="text-h1">Decision approvals</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Officers recommend; only a supervisor gives the final answer. The claim that has waited
            longest is first.
          </p>
        </div>
        {data ? (
          <p role="status" className="text-ink/70">
            {data.total === 0
              ? 'Nothing is waiting'
              : data.total === 1
                ? '1 recommendation is waiting'
                : `${data.total} recommendations are waiting`}
          </p>
        ) : null}
      </div>

      {data === undefined && error === undefined ? (
        <div role="status" aria-label="Loading decision approvals" className="grid gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : data.approvals.length === 0 ? (
        <EmptyState
          icon="seal"
          title="Nothing is waiting for your decision"
          description="When an officer recommends approving or declining a claim, it will appear here."
          action={
            <LinkButton to="/staff/claims" variant="secondary">
              Open the claims queue
            </LinkButton>
          }
        />
      ) : (
        <>
          <ul className="grid gap-3">
            {data.approvals.map((item) => (
              <ApprovalRow key={item.id} item={item} />
            ))}
          </ul>
          {data.total > data.approvals.length ? (
            <p className="text-ink/70">
              Showing the {data.approvals.length} longest waits of {data.total}. Answer some and the
              rest will appear.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
