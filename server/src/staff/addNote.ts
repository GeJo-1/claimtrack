/**
 * ============================================================
 * FILE: server/src/staff/addNote.ts
 * PURPOSE: Saves an internal note on a claim. Notes are for staff only.
 * USED BY: the notes route in server/src/routes/staff.ts.
 * HOW IT WORKS (plain English): 1) in ONE all-or-nothing transaction the note is saved, a line is
 *   added to the claim's INTERNAL history ("Kofi added an internal note", never the note text,
 *   and never visible to the customer) and the audit log records that a note was added 2) the note
 *   text itself is kept only in the notes table, so the audit log holds no free-text claim
 *   details (data minimisation). Every staff member may add notes, including on finished claims.
 * RELATED REQUIREMENT: Section 5.3 (internal notes never visible to customers); Section 5.4 (audit)
 * ============================================================
 */

import type { AuthUser } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import type { StaffClaim } from './loadStaffClaim';

/** Takes the signed-in staff member, the claim, the cleaned note text and the HTTP request ID. */
export async function addNote(input: {
  user: AuthUser;
  claim: StaffClaim;
  body: string;
  requestId: string;
}) {
  const { user, claim, body, requestId } = input;

  return prisma.$transaction(async (tx) => {
    const note = await tx.internalNote.create({
      data: { claimId: claim.id, authorId: user.id, body },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    await tx.claimEvent.create({
      data: {
        claimId: claim.id,
        type: 'NOTE_ADDED',
        message: `${user.firstName} ${user.lastName} added an internal note.`,
        visibleToCustomer: false,
        actorId: user.id,
      },
    });

    await writeAudit(tx, {
      action: 'NOTE_ADDED',
      actor: actorFromUser(user),
      claimId: claim.id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'InternalNote',
      entityId: note.id,
      detail: `Added an internal note (request ${requestId})`,
    });

    return note;
  });
}
