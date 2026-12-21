/**
 * ============================================================
 * FILE: server/src/staff/recommendDecision.ts
 * PURPOSE: An officer records a RECOMMENDATION (approve or decline) with a written reason. This
 *   sends the claim to a supervisor. It never decides the claim.
 * USED BY: the recommend route in server/src/routes/staff.ts.
 * HOW IT WORKS (plain English): 1) the shared rules check this person may recommend now (the
 *   officer handling the claim, or a supervisor; the claim must be in Assessment) 2) in ONE
 *   all-or-nothing transaction: the claim moves to "Decision pending" (only if it is STILL in
 *   Assessment), the recommendation and reason are saved as an open decision, the customer's
 *   timeline and notifications are told only that the claim now waits for a supervisor's final
 *   decision (never the recommendation or the reason), every active supervisor gets a notification,
 *   and the audit log records who recommended (the reason stays in the decision, not in the log)
 *   3) a claim can have only one open decision at a time.
 * RELATED REQUIREMENT: Section 5.3 and 7F (recommend with a reason; supervisor decides); Section 5.4 (audit)
 * ============================================================
 */

import {
  CLAIM_STATUS_LABELS,
  staffActionsFor,
  type AuthUser,
  type RecommendDecisionInput,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { conflict, forbidden, invalidTransition } from '../errors/AppError';
import type { StaffClaim } from './loadStaffClaim';

export type RecommendationResult = {
  id: string;
  status: 'DECISION_PENDING';
  decision: { id: string; recommendation: 'APPROVE' | 'DECLINE' };
};

const CUSTOMER_MESSAGE =
  'Your claim has been assessed and is now waiting for a supervisor to make the final decision.';

/** Takes the signed-in staff member, the claim, the cleaned recommendation and the HTTP request ID. */
export async function recommendDecision(input: {
  user: AuthUser;
  claim: StaffClaim;
  recommendation: RecommendDecisionInput;
  requestId: string;
}): Promise<RecommendationResult> {
  const { user, claim, recommendation, requestId } = input;
  const from = claim.status;

  const actions = staffActionsFor({
    role: user.role,
    userId: user.id,
    status: from,
    assignedOfficerId: claim.assignedOfficerId,
  });
  if (!actions.canWork)
    throw forbidden('Take this claim first. Only the officer handling a claim can change it.');
  if (!actions.canRecommend)
    throw invalidTransition(
      `A recommendation can be made only while a claim is in assessment. This claim is "${CLAIM_STATUS_LABELS[from]}".`,
    );

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    // One open decision at a time.
    const open = await tx.decision.findFirst({
      where: { claimId: claim.id, resolution: null },
      select: { id: true },
    });
    if (open) throw conflict('This claim already has a recommendation waiting for a decision.');

    const moved = await tx.claim.updateMany({
      where: { id: claim.id, status: 'ASSESSMENT' },
      data: { status: 'DECISION_PENDING', statusChangedAt: now },
    });
    if (moved.count === 0)
      throw conflict('Someone just changed this claim. Please refresh and try again.');

    const decision = await tx.decision.create({
      data: {
        claimId: claim.id,
        recommendation: recommendation.recommendation,
        recommendationReason: recommendation.reason,
        recommendedById: user.id,
        recommendedAt: now,
      },
      select: { id: true, recommendation: true },
    });

    // The customer learns only that a supervisor will decide.
    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'RECOMMENDATION_RECORDED',
        message: CUSTOMER_MESSAGE,
        visibleToCustomer: true,
        fromStatus: from,
        toStatus: 'DECISION_PENDING',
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
        body: `${claim.reference ?? 'Your claim'}: ${CUSTOMER_MESSAGE}`,
      },
    });

    // Every active supervisor (except the person who just did this) is told a decision is waiting.
    const supervisors = await tx.user.findMany({
      where: { role: 'SUPERVISOR', status: 'ACTIVE', id: { not: user.id } },
      select: { id: true },
    });
    if (supervisors.length > 0) {
      await tx.notification.createMany({
        data: supervisors.map((supervisor) => ({
          userId: supervisor.id,
          claimId: claim.id,
          type: 'GENERAL' as const,
          title: 'A decision is waiting for you',
          body: `${claim.reference ?? 'A claim'} has a recommendation from ${user.firstName} ${user.lastName} and needs your decision.`,
        })),
      });
    }

    await writeAudit(tx, {
      action: 'DECISION_RECOMMENDED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'Decision',
      entityId: decision.id,
      before: { status: from },
      after: { status: 'DECISION_PENDING', recommendation: decision.recommendation },
      detail: `Recommended to ${decision.recommendation === 'APPROVE' ? 'approve' : 'decline'} the claim (request ${requestId})`,
    });

    return { id: claim.id, status: 'DECISION_PENDING' as const, decision };
  });
}
