/**
 * ============================================================
 * FILE: server/src/staff/resolveDecision.ts
 * PURPOSE: A supervisor gives the FINAL answer on a claim: approve it, decline it, or send it back
 *   to assessment. This is the only place a claim can become Approved or Declined.
 * USED BY: the resolve route in server/src/routes/staff.ts.
 * HOW IT WORKS (plain English): 1) only a supervisor (the route checks the permission) and only
 *   while the claim is "Decision pending" with a recommendation waiting 2) the supervisor always
 *   writes a reason; declining also needs the plain-words reason the customer will read
 *   3) in ONE all-or-nothing transaction: the decision is closed (only if it is STILL open), the
 *   claim moves on (only if it is STILL waiting), the customer's timeline and notification are
 *   written, the officer who recommended is told what happened, and the audit log records whether
 *   the supervisor CONFIRMED or OVERRODE the recommendation 4) approving stamps the date liability
 *   was admitted, which starts the NIC discharge-voucher deadline clock (Stage 6) 5) sending a
 *   claim back keeps the history: the old recommendation stays, marked "sent back".
 *   The internal reason is never shown to the customer; the customer-facing reason is.
 * RELATED REQUIREMENT: Section 5.3 and 7F (supervisor confirms or overrides with a reason);
 *   Section 5.4 (audit); Section 5.6 (NIC clock)
 * ============================================================
 */

import {
  canTransition,
  type AuthUser,
  type ClaimStatus,
  type DecisionResolution,
  type ResolveDecisionInput,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { conflict, invalidTransition } from '../errors/AppError';
import type { StaffClaim } from './loadStaffClaim';

export type ResolutionResult = { id: string; status: ClaimStatus; resolution: DecisionResolution };

const STATUS_FOR: Record<DecisionResolution, ClaimStatus> = {
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
  SENT_BACK: 'ASSESSMENT',
};

/** The line the customer reads on their timeline. */
function customerMessage(input: ResolveDecisionInput): string {
  switch (input.resolution) {
    case 'APPROVED':
      return 'Good news: your claim has been approved. We will be in touch about the settlement.';
    case 'DECLINED':
      return `We are sorry: your claim has been declined. ${input.customerFacingReason ?? ''}`.trim();
    case 'SENT_BACK':
      return 'Your claim has moved back to assessment while we look at it again.';
  }
}

/** Takes the signed-in supervisor, the claim, the cleaned answer and the HTTP request ID. */
export async function resolveDecision(input: {
  user: AuthUser;
  claim: StaffClaim;
  answer: ResolveDecisionInput;
  requestId: string;
}): Promise<ResolutionResult> {
  const { user, claim, answer, requestId } = input;
  const from: ClaimStatus = claim.status;
  const to = STATUS_FOR[answer.resolution];

  if (from !== 'DECISION_PENDING' || !canTransition(from, to, user.role))
    throw invalidTransition(
      'There is no recommendation waiting for a final decision on this claim.',
    );

  const message = customerMessage(answer);

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const open = await tx.decision.findFirst({
      where: { claimId: claim.id, resolution: null },
      orderBy: { recommendedAt: 'desc' },
      select: { id: true, recommendation: true, recommendedById: true },
    });
    if (!open) throw conflict('There is no recommendation waiting for a final decision.');

    // Close the decision, only if it is STILL open.
    const closed = await tx.decision.updateMany({
      where: { id: open.id, resolution: null },
      data: {
        resolution: answer.resolution,
        resolutionReason: answer.reason,
        customerFacingReason:
          answer.resolution === 'DECLINED' ? (answer.customerFacingReason ?? null) : null,
        resolvedById: user.id,
        resolvedAt: now,
      },
    });
    if (closed.count === 0) throw conflict('This decision was just made by someone else.');

    // Move the claim, only if it is STILL waiting.
    const moved = await tx.claim.updateMany({
      where: { id: claim.id, status: 'DECISION_PENDING' },
      data: {
        status: to,
        statusChangedAt: now,
        ...(answer.resolution === 'APPROVED' ? { liabilityAdmittedAt: now } : {}),
      },
    });
    if (moved.count === 0)
      throw conflict('Someone just changed this claim. Please refresh and try again.');

    // The customer's timeline and notification.
    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'DECISION_MADE',
        message,
        visibleToCustomer: true,
        fromStatus: from,
        toStatus: to,
        actorId: user.id,
        createdAt: now,
      },
    });
    await tx.notification.create({
      data: {
        userId: claim.customerId,
        claimId: claim.id,
        type: answer.resolution === 'SENT_BACK' ? 'STATUS_CHANGED' : 'DECISION_MADE',
        title:
          answer.resolution === 'SENT_BACK'
            ? 'Your claim has been updated'
            : 'A decision was made on your claim',
        body: `${claim.reference ?? 'Your claim'}: ${message}`,
      },
    });

    // Tell the officer who recommended, unless they are the one answering.
    const overrode =
      (open.recommendation === 'APPROVE' && answer.resolution === 'DECLINED') ||
      (open.recommendation === 'DECLINE' && answer.resolution === 'APPROVED');
    const outcome =
      answer.resolution === 'SENT_BACK'
        ? 'sent the claim back to assessment'
        : overrode
          ? `overrode your recommendation and ${answer.resolution === 'APPROVED' ? 'approved' : 'declined'} the claim`
          : `confirmed your recommendation and ${answer.resolution === 'APPROVED' ? 'approved' : 'declined'} the claim`;
    if (open.recommendedById !== user.id) {
      await tx.notification.create({
        data: {
          userId: open.recommendedById,
          claimId: claim.id,
          type: 'GENERAL',
          title: 'A supervisor answered your recommendation',
          body: `${claim.reference ?? 'A claim'}: ${user.firstName} ${user.lastName} ${outcome}.`,
        },
      });
    }

    // The permanent record. Reasons stay in the decision itself, not in the log.
    await writeAudit(tx, {
      action: 'DECISION_CONFIRMED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'Decision',
      entityId: open.id,
      before: { status: from, recommendation: open.recommendation },
      after: { status: to, resolution: answer.resolution },
      detail: `Supervisor ${outcome.replace('your recommendation', 'the recommendation')} (request ${requestId})`,
    });

    return { id: claim.id, status: to, resolution: answer.resolution };
  });
}
