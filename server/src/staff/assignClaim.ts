/**
 * ============================================================
 * FILE: server/src/staff/assignClaim.ts
 * PURPOSE: Puts a claim in an officer's hands: an officer "takes" it, or a supervisor assigns it.
 * USED BY: server/src/routes/staff.ts (take and assign routes).
 * HOW IT WORKS (plain English): 1) only claims that still need work (not declined, settled or
 *   closed) can be handed over 2) TAKE works only on a claim nobody has yet 3) ASSIGN (supervisor)
 *   can give a claim to any active officer or supervisor, or move it from one to another, but not
 *   to the person who already has it 4) in ONE all-or-nothing transaction the claim's handler is
 *   changed, a line is added to the claim's INTERNAL history (the customer never sees it), the
 *   audit log gets an entry with before and after, and the new officer is notified (unless they
 *   did it themselves) 5) the change is made only if the claim still has the handler we saw a
 *   moment ago, so two people clicking at the same time cannot both win.
 * RELATED REQUIREMENT: Section 5.3 (assign to me; supervisor assignment); Section 5.4 (audit)
 * ============================================================
 */

import { isOpenStatus, type AuthUser, OPEN_STATUSES } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { AppError, conflict } from '../errors/AppError';
import type { StaffClaim } from './loadStaffClaim';

export type Handler = { id: string; firstName: string; lastName: string };
export type AssignmentResult = { id: string; assignedOfficer: Handler };

const RACE_MESSAGE = 'Someone just changed this claim. Please refresh and try again.';
const nameOf = (person: { firstName: string; lastName: string }): string =>
  `${person.firstName} ${person.lastName}`;

// ------------------------------------------------------------
// SECTION 1: The change itself (used by both take and assign)
// ------------------------------------------------------------
async function applyAssignment(input: {
  actor: AuthUser;
  claim: StaffClaim;
  handler: Handler;
  message: string;
  requestId: string;
}): Promise<AssignmentResult> {
  const { actor, claim, handler, message, requestId } = input;

  return prisma.$transaction(async (tx) => {
    // Only if the claim is STILL open and STILL has the handler we saw.
    const changed = await tx.claim.updateMany({
      where: {
        id: claim.id,
        assignedOfficerId: claim.assignedOfficerId,
        status: { in: [...OPEN_STATUSES] },
      },
      data: { assignedOfficerId: handler.id },
    });
    if (changed.count === 0) throw conflict(RACE_MESSAGE);

    // Internal history only: the customer's timeline never shows who handles the claim.
    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'ASSIGNED',
        message,
        visibleToCustomer: false,
        actorId: actor.id,
      },
    });

    if (handler.id !== actor.id) {
      await tx.notification.create({
        data: {
          userId: handler.id,
          claimId: claim.id,
          type: 'ASSIGNED',
          title: 'A claim was assigned to you',
          body: `${claim.reference ?? 'A claim'} was assigned to you by ${nameOf(actor)}.`,
        },
      });
    }

    await writeAudit(tx, {
      action: 'CLAIM_ASSIGNED',
      actor: actorFromUser(actor),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'Claim',
      entityId: claim.id,
      before: {
        assignedOfficer: claim.assignedOfficer ? nameOf(claim.assignedOfficer) : null,
      },
      after: { assignedOfficer: nameOf(handler) },
      detail: `${message} (request ${requestId})`,
    });

    return { id: claim.id, assignedOfficer: handler };
  });
}

// ------------------------------------------------------------
// SECTION 2: An officer takes an unassigned claim
// ------------------------------------------------------------
/** Takes the signed-in officer, the claim and the HTTP request ID. */
export async function takeClaim(input: {
  user: AuthUser;
  claim: StaffClaim;
  requestId: string;
}): Promise<AssignmentResult> {
  const { user, claim, requestId } = input;

  if (!isOpenStatus(claim.status)) throw conflict('This claim is finished, so it cannot be taken.');
  if (claim.assignedOfficer)
    throw conflict(`This claim is already assigned to ${nameOf(claim.assignedOfficer)}.`);

  return applyAssignment({
    actor: user,
    claim,
    handler: { id: user.id, firstName: user.firstName, lastName: user.lastName },
    message: `${nameOf(user)} took this claim.`,
    requestId,
  });
}

// ------------------------------------------------------------
// SECTION 3: A supervisor assigns a claim
// ------------------------------------------------------------
/** Takes the supervisor, the claim, the chosen officer's id and the HTTP request ID. */
export async function assignClaimToOfficer(input: {
  user: AuthUser;
  claim: StaffClaim;
  officerId: string;
  requestId: string;
}): Promise<AssignmentResult> {
  const { user, claim, officerId, requestId } = input;

  if (!isOpenStatus(claim.status))
    throw conflict('This claim is finished, so it cannot be assigned.');

  // The person must be an active officer or supervisor (never a customer or an administrator).
  const officer = await prisma.user.findFirst({
    where: { id: officerId, status: 'ACTIVE', role: { in: ['CLAIMS_OFFICER', 'SUPERVISOR'] } },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!officer)
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', {
      officerId: ['Please choose an active claims officer.'],
    });

  if (claim.assignedOfficerId === officer.id)
    throw conflict(`This claim is already assigned to ${nameOf(officer)}.`);

  return applyAssignment({
    actor: user,
    claim,
    handler: officer,
    message: `${nameOf(user)} assigned this claim to ${nameOf(officer)}.`,
    requestId,
  });
}
