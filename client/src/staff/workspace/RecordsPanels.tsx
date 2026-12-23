/**
 * ============================================================
 * FILE: client/src/staff/workspace/RecordsPanels.tsx
 * PURPOSE: The history of requests for information and of decisions on this claim.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): 1) each request shows what was asked, the items, the reply-by date and
 *   whether it is open, answered or cancelled (always in words), with the customer's answer when
 *   there is one 2) each decision shows the officer's recommendation and reason, then the
 *   supervisor's final answer, the internal reason and exactly what the customer was told.
 * RELATED REQUIREMENT: Section 5.3 (requests and decisions); Goal 4 (accountability)
 * ============================================================
 */

import { Icon } from '@/components/Icon';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime } from '@/lib/format';
import { fullName } from '../format';
import type {
  InformationRequestState,
  WorkspaceClaim,
  WorkspaceDecision,
  WorkspaceInfoRequest,
} from '../types';
import { Panel } from './Panel';

const REQUEST_STATE: Record<InformationRequestState, { label: string; style: string }> = {
  OPEN: { label: 'Waiting for the customer', style: 'bg-status-info/16 border-status-info/45' },
  RESPONDED: { label: 'Answered', style: 'bg-status-settled/14 border-status-settled/35' },
  CANCELLED: { label: 'Cancelled', style: 'bg-ink/8 border-ink/20' },
};

function RequestCard({ request }: { request: WorkspaceInfoRequest }) {
  const state = REQUEST_STATE[request.status];
  return (
    <li className="rounded-card border border-line bg-well/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={cn(
            'inline-flex rounded-full border px-2.5 py-0.5 text-sm font-semibold',
            state.style,
          )}
        >
          {state.label}
        </span>
        <p className="text-sm text-ink/70">
          {fullName(request.requestedBy)} · {formatDateTime(request.createdAt)}
        </p>
      </div>
      <p className="mt-2 wrap-break-word whitespace-pre-wrap">{request.message}</p>
      {request.requestedItems.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {request.requestedItems.map((item) => (
            <li key={item} className="wrap-break-word">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      {request.replyByDate ? (
        <p className="mt-2 text-sm text-ink/70">Reply by {formatDate(request.replyByDate)}</p>
      ) : null}
      {request.response ? (
        <div className="mt-3 border-t border-line pt-2">
          <p className="ct-th">
            Customer's reply{request.respondedAt ? ` · ${formatDateTime(request.respondedAt)}` : ''}
          </p>
          <p className="mt-1 wrap-break-word whitespace-pre-wrap">{request.response}</p>
        </div>
      ) : null}
    </li>
  );
}

export function InformationRequestsPanel({ claim }: { claim: WorkspaceClaim }) {
  if (claim.informationRequests.length === 0) return null;
  return (
    <Panel id="requests" eyebrow="Customer contact" title="Requests for information">
      <ul className="grid gap-3">
        {claim.informationRequests.map((request) => (
          <RequestCard key={request.id} request={request} />
        ))}
      </ul>
    </Panel>
  );
}

const RECOMMENDATION_WORDS = { APPROVE: 'Approve', DECLINE: 'Decline' } as const;
const RESOLUTION_WORDS = {
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  SENT_BACK: 'Sent back for more work',
} as const;

function DecisionCard({ decision }: { decision: WorkspaceDecision }) {
  return (
    <li className="rounded-card border border-line bg-well/50 p-3">
      <p className="ct-th">Recommendation</p>
      <p className="mt-0.5 font-semibold">
        {RECOMMENDATION_WORDS[decision.recommendation]}{' '}
        <span className="font-normal text-ink/70">
          · {fullName(decision.recommendedBy)} · {formatDateTime(decision.recommendedAt)}
        </span>
      </p>
      <p className="mt-1 wrap-break-word whitespace-pre-wrap">{decision.recommendationReason}</p>

      <div className="mt-3 border-t border-line pt-2">
        {decision.resolution ? (
          <>
            <p className="ct-th">Supervisor's decision</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-semibold">
              <Icon name="seal" size={18} weight="duotone" accent className="text-brand" />
              {RESOLUTION_WORDS[decision.resolution]}
              {decision.resolvedBy ? (
                <span className="font-normal text-ink/70">
                  · {fullName(decision.resolvedBy)}
                  {decision.resolvedAt ? ` · ${formatDateTime(decision.resolvedAt)}` : ''}
                </span>
              ) : null}
            </p>
            {decision.resolutionReason ? (
              <p className="mt-1 wrap-break-word whitespace-pre-wrap">
                {decision.resolutionReason}
              </p>
            ) : null}
            {decision.customerFacingReason ? (
              <p className="mt-2 text-sm">
                <span className="font-semibold">Told to the customer: </span>
                <span className="wrap-break-word whitespace-pre-wrap">
                  {decision.customerFacingReason}
                </span>
              </p>
            ) : null}
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-ink/80">
            <Icon name="clock" size={18} weight="duotone" />
            Waiting for a supervisor.
          </p>
        )}
      </div>
    </li>
  );
}

export function DecisionsPanel({ claim }: { claim: WorkspaceClaim }) {
  if (claim.decisions.length === 0) return null;
  return (
    <Panel id="decisions" eyebrow="Accountability" title="Decisions">
      <ul className="grid gap-3">
        {claim.decisions.map((decision) => (
          <DecisionCard key={decision.id} decision={decision} />
        ))}
      </ul>
    </Panel>
  );
}
