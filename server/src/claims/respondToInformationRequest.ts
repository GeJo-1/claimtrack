/**
 * ============================================================
 * FILE: server/src/claims/respondToInformationRequest.ts
 * PURPOSE: Records a customer's reply to an officer's request for more information.
 * USED BY: the reply route in server/src/routes/customerClaims.ts.
 * HOW IT WORKS (plain English): 1) the request must belong to THIS claim and still be open
 *   2) in ONE all-or-nothing transaction: the request becomes "responded" with the customer's
 *   words, the claim goes back from "Information requested" to "Under review", the customer's
 *   timeline gets a line, the audit log gets an entry, and the assigned officer (if any) is
 *   notified 3) each of those moves only happens if the claim and the request are STILL in
 *   the expected state at that instant, so a double click or two open tabs cannot answer the
 *   same request twice. If any part fails, none of it is kept.
 *   The reply text itself is NOT copied into the audit log (data minimisation); the log says
 *   that a reply was sent and how many files came with it.
 * RELATED REQUIREMENT: Section 5.3 (information requests, status machine); Section 5.4 (audit)
 * ============================================================
 */

import type { AuthUser } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { conflict, notFound } from '../errors/AppError';
import type { OwnClaim } from './ownClaim';

// ------------------------------------------------------------
// SECTION 1: Reply
// ------------------------------------------------------------
export type InformationReplyResult = { id: string; status: 'UNDER_REVIEW' };

const ALREADY_ANSWERED = 'This request for information has already been answered.';

/** Takes the customer, their claim, the request's id, the reply text and the HTTP request ID. */
export async function respondToInformationRequest(input: {
  user: AuthUser;
  claim: OwnClaim;
  informationRequestId: string;
  response: string;
  requestId: string;
}): Promise<InformationReplyResult> {
  const { user, claim, informationRequestId, response, requestId } = input;

  // 1. The request must belong to THIS claim (an id from another claim finds nothing).
  const found = await prisma.informationRequest.findFirst({
    where: { id: informationRequestId, claimId: claim.id },
    select: { id: true, status: true },
  });
  if (!found) throw notFound('We could not find that request for information.');
  if (found.status !== 'OPEN' || claim.status !== 'INFORMATION_REQUESTED')
    throw conflict(ALREADY_ANSWERED);

  // 2. Everything together, or nothing.
  return prisma.$transaction(async (tx) => {
    const now = new Date();

    // The request: only if it is STILL open.
    const answered = await tx.informationRequest.updateMany({
      where: { id: found.id, status: 'OPEN' },
      data: { status: 'RESPONDED', response, respondedAt: now },
    });
    if (answered.count === 0) throw conflict(ALREADY_ANSWERED);

    // The claim: only if it is STILL waiting for this customer.
    const moved = await tx.claim.updateMany({
      where: { id: claim.id, customerId: user.id, status: 'INFORMATION_REQUESTED' },
      data: { status: 'UNDER_REVIEW', statusChangedAt: now },
    });
    if (moved.count === 0) throw conflict(ALREADY_ANSWERED);

    // What the customer sees on the timeline (same wording the demo data uses).
    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'INFO_RESPONDED',
        message: 'Thank you. We received your reply and have resumed your claim.',
        visibleToCustomer: true,
        fromStatus: 'INFORMATION_REQUESTED',
        toStatus: 'UNDER_REVIEW',
        actorId: user.id,
        createdAt: now,
      },
    });

    // Tell the officer who is handling the claim, if one has been assigned.
    const owner = await tx.claim.findUnique({
      where: { id: claim.id },
      select: { assignedOfficerId: true },
    });
    if (owner?.assignedOfficerId) {
      await tx.notification.create({
        data: {
          userId: owner.assignedOfficerId,
          claimId: claim.id,
          type: 'GENERAL',
          title: 'The customer replied to your request',
          body: `${claim.reference ?? 'A claim'} is back in review. The customer answered your request for information.`,
        },
      });
    }

    // The permanent record (the reply text is deliberately not copied here).
    const files = await tx.claimDocument.count({ where: { informationRequestId: found.id } });
    await writeAudit(tx, {
      action: 'INFO_RESPONDED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'InformationRequest',
      entityId: found.id,
      before: { status: 'INFORMATION_REQUESTED' },
      after: { status: 'UNDER_REVIEW' },
      detail: `Replied to a request for information; ${files} file(s) attached (request ${requestId})`,
    });

    return { id: claim.id, status: 'UNDER_REVIEW' as const };
  });
}
