/**
 * ============================================================
 * FILE: server/src/staff/changeStatus.ts
 * PURPOSE: Moves a claim to its next status (for example Submitted to Under review).
 * USED BY: the status route in server/src/routes/staff.ts.
 * HOW IT WORKS (plain English): 1) asks the shared rules what THIS person may do to THIS claim
 *   right now (the officer handling it, or a supervisor; only legal next statuses) 2) refuses
 *   anything else with a clear reason; moves that need their own proper flow (asking the customer
 *   for information, recommending or taking a decision) are pointed to that flow 3) in ONE
 *   all-or-nothing transaction: the status changes (only if the claim is STILL in the status we
 *   saw, so two people cannot both move it), a line is added to the customer's timeline, the
 *   customer gets a notification, and the audit log records before and after 4) withdrawing an
 *   information request (moving back to Under review) also cancels the open request 5) settlement
 *   and closing stamp the date on the claim, which the NIC deadline clock uses later.
 * RELATED REQUIREMENT: Section 5.3 (status state machine enforced on the server); Section 5.4 (audit)
 * ============================================================
 */

import {
  CLAIM_STATUS_LABELS,
  staffActionsFor,
  type AuthUser,
  type ClaimStatus,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { conflict, forbidden, invalidTransition } from '../errors/AppError';
import type { StaffClaim } from './loadStaffClaim';

export type StatusChangeResult = { id: string; status: ClaimStatus };

// ------------------------------------------------------------
// SECTION 1: What the customer is told
// ------------------------------------------------------------
/** The plain-English line the customer sees on their timeline. */
export function customerMessageFor(from: ClaimStatus, to: ClaimStatus): string {
  if (from === 'INFORMATION_REQUESTED' && to === 'UNDER_REVIEW')
    return 'We no longer need the information we asked for. Your claim is back in review.';
  switch (to) {
    case 'UNDER_REVIEW':
      return 'Your claim is now being reviewed by our team.';
    case 'ASSESSMENT':
      return 'Your claim has moved to assessment.';
    case 'SETTLEMENT_RECORDED':
      return 'A settlement has been recorded for your claim.';
    case 'CLOSED':
      return 'Your claim is now closed.';
    default:
      return `Your claim is now: ${CLAIM_STATUS_LABELS[to]}.`;
  }
}

// ------------------------------------------------------------
// SECTION 2: Why a move was refused
// ------------------------------------------------------------
function refusal(to: ClaimStatus, from: ClaimStatus): Error {
  if (to === 'INFORMATION_REQUESTED')
    return invalidTransition(
      'Use "Request information" so the customer is told exactly what you need.',
    );
  if (to === 'DECISION_PENDING' || to === 'APPROVED' || to === 'DECLINED')
    return invalidTransition(
      'Decisions are made with a recommendation and a written reason, not with the status control.',
    );
  return invalidTransition(
    `A claim that is "${CLAIM_STATUS_LABELS[from]}" cannot be moved to "${CLAIM_STATUS_LABELS[to]}".`,
  );
}

// ------------------------------------------------------------
// SECTION 3: The change
// ------------------------------------------------------------
/** Takes the signed-in staff member, the claim, the wanted status and the HTTP request ID. */
export async function changeStatus(input: {
  user: AuthUser;
  claim: StaffClaim;
  toStatus: ClaimStatus;
  requestId: string;
}): Promise<StatusChangeResult> {
  const { user, claim, toStatus, requestId } = input;
  const from: ClaimStatus = claim.status;

  const actions = staffActionsFor({
    role: user.role,
    userId: user.id,
    status: from,
    assignedOfficerId: claim.assignedOfficerId,
  });
  if (!actions.canWork)
    throw forbidden('Take this claim first. Only the officer handling a claim can change it.');
  if (!actions.nextStatuses.includes(toStatus)) throw refusal(toStatus, from);

  const message = customerMessageFor(from, toStatus);

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    // Only if the claim is STILL in the status we saw.
    const moved = await tx.claim.updateMany({
      where: { id: claim.id, status: from },
      data: {
        status: toStatus,
        statusChangedAt: now,
        ...(toStatus === 'SETTLEMENT_RECORDED' ? { settlementRecordedAt: now } : {}),
        ...(toStatus === 'CLOSED' ? { closedAt: now } : {}),
      },
    });
    if (moved.count === 0)
      throw conflict('Someone just changed this claim. Please refresh and try again.');

    // Withdrawing a request for information cancels the request that was waiting.
    if (from === 'INFORMATION_REQUESTED') {
      await tx.informationRequest.updateMany({
        where: { claimId: claim.id, status: 'OPEN' },
        data: { status: 'CANCELLED' },
      });
    }

    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'STATUS_CHANGED',
        message,
        visibleToCustomer: true,
        fromStatus: from,
        toStatus,
        actorId: user.id,
        createdAt: now,
      },
    });

    await tx.notification.create({
      data: {
        userId: claim.customerId,
        claimId: claim.id,
        type: 'STATUS_CHANGED',
        title: 'Your claim has been updated',
        body: `${claim.reference ?? 'Your claim'}: ${message}`,
      },
    });

    await writeAudit(tx, {
      action: 'STATUS_CHANGED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'Claim',
      entityId: claim.id,
      before: { status: from },
      after: { status: toStatus },
      detail: `Status changed from ${CLAIM_STATUS_LABELS[from]} to ${CLAIM_STATUS_LABELS[toStatus]} (request ${requestId})`,
    });

    return { id: claim.id, status: toStatus };
  });
}
