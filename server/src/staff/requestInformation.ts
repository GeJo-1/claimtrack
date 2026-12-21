/**
 * ============================================================
 * FILE: server/src/staff/requestInformation.ts
 * PURPOSE: An officer asks the customer for more information, and the claim waits for the reply.
 * USED BY: the information-request route in server/src/routes/staff.ts.
 * HOW IT WORKS (plain English): 1) the shared rules decide whether this person may do it now (the
 *   officer handling the claim, or a supervisor; the claim must be Under review or in Assessment)
 *   2) the reply-by date, if given, must be today or later and within 60 days 3) in ONE
 *   all-or-nothing transaction: the claim moves to "Information requested" (only if it is STILL in
 *   the status we saw), the request is saved with the message, the items and the date, the customer's
 *   timeline and notifications get a line, and the audit log records it 4) the customer answers
 *   through their own claim page (see claims/respondToInformationRequest.ts). The audit entry says
 *   how many items were asked for, not the message text.
 * RELATED REQUIREMENT: Section 5.3 (request information); Section 5.4 (audit)
 * ============================================================
 */

import {
  checkReplyByDate,
  CLAIM_STATUS_LABELS,
  staffActionsFor,
  type AuthUser,
  type RequestInformationInput,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { AppError, conflict, forbidden, invalidTransition } from '../errors/AppError';
import type { StaffClaim } from './loadStaffClaim';

export type InformationRequestResult = {
  id: string;
  status: 'INFORMATION_REQUESTED';
  informationRequest: { id: string; replyByDate: Date | null };
};

const CUSTOMER_MESSAGE =
  'We need more information to continue with your claim. Please open your claim to see what we asked for.';

/** Takes the signed-in staff member, the claim, the cleaned request and the HTTP request ID. */
export async function requestInformation(input: {
  user: AuthUser;
  claim: StaffClaim;
  request: RequestInformationInput;
  requestId: string;
}): Promise<InformationRequestResult> {
  const { user, claim, request, requestId } = input;
  const from = claim.status;

  const actions = staffActionsFor({
    role: user.role,
    userId: user.id,
    status: from,
    assignedOfficerId: claim.assignedOfficerId,
  });
  if (!actions.canWork)
    throw forbidden('Take this claim first. Only the officer handling a claim can change it.');
  if (!actions.canRequestInformation)
    throw invalidTransition(
      `Information can be requested only while a claim is under review or in assessment. This claim is "${CLAIM_STATUS_LABELS[from]}".`,
    );

  if (request.replyByDate) {
    const problem = checkReplyByDate(request.replyByDate);
    if (problem)
      throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
        replyByDate: [problem],
      });
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();

    const moved = await tx.claim.updateMany({
      where: { id: claim.id, status: from },
      data: { status: 'INFORMATION_REQUESTED', statusChangedAt: now },
    });
    if (moved.count === 0)
      throw conflict('Someone just changed this claim. Please refresh and try again.');

    const created = await tx.informationRequest.create({
      data: {
        claimId: claim.id,
        requestedById: user.id,
        message: request.message,
        requestedItems: request.requestedItems,
        replyByDate: request.replyByDate ? new Date(`${request.replyByDate}T00:00:00.000Z`) : null,
        createdAt: now,
      },
      select: { id: true, replyByDate: true },
    });

    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'INFO_REQUESTED',
        message: CUSTOMER_MESSAGE,
        visibleToCustomer: true,
        fromStatus: from,
        toStatus: 'INFORMATION_REQUESTED',
        actorId: user.id,
        createdAt: now,
      },
    });

    await tx.notification.create({
      data: {
        userId: claim.customerId,
        claimId: claim.id,
        type: 'INFO_REQUESTED',
        title: 'We need more information from you',
        body: `${claim.reference ?? 'Your claim'}: ${CUSTOMER_MESSAGE}`,
      },
    });

    await writeAudit(tx, {
      action: 'INFO_REQUESTED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'InformationRequest',
      entityId: created.id,
      before: { status: from },
      after: { status: 'INFORMATION_REQUESTED' },
      detail: `Asked the customer for ${request.requestedItems.length} item(s) (request ${requestId})`,
    });

    return { id: claim.id, status: 'INFORMATION_REQUESTED' as const, informationRequest: created };
  });
}
