/**
 * ============================================================
 * FILE: server/src/claims/deleteDraft.ts
 * PURPOSE: Deletes an unfinished claim, and everything that belongs only to it.
 * USED BY: the delete route in server/src/routes/customerClaims.ts
 * HOW IT WORKS (plain English): in ONE all-or-nothing transaction: 1) "touch" the claim, but
 *   only if it is STILL a draft. This also locks it, so a Submit happening at the same moment
 *   has to wait, and cannot be undone by us. 2) remove its documents, timeline, notifications
 *   and messages, then the claim itself 3) write a DRAFT_DELETED audit entry, which stays
 *   forever. After the database change succeeds, the stored files are removed from disk.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard); Section 5.4 (audit); Section 5.5 (data minimisation)
 * ============================================================
 */

import type { AuthUser } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { removeStoredFile } from '../documents/storage';
import { conflict } from '../errors/AppError';
import type { OwnClaim } from './ownClaim';

/** Takes the owner, their draft and the request ID; deletes the draft or throws a 409. */
export async function deleteDraft(input: {
  user: AuthUser;
  claim: OwnClaim;
  requestId: string;
}): Promise<void> {
  const { user, claim, requestId } = input;

  const documents = await prisma.claimDocument.findMany({
    where: { claimId: claim.id },
    select: { storedName: true },
  });

  await prisma.$transaction(async (tx) => {
    // Touch the row only if it is still a draft. A claim submitted a moment ago matches nothing here.
    const stillDraft = await tx.claim.updateMany({
      where: { id: claim.id, status: 'DRAFT' },
      data: { wizardStep: claim.wizardStep },
    });
    if (stillDraft.count === 0) throw conflict('Only unfinished claims can be deleted.');

    await tx.claimDocument.deleteMany({ where: { claimId: claim.id } });
    await tx.claimEvent.deleteMany({ where: { claimId: claim.id } });
    await tx.notification.deleteMany({ where: { claimId: claim.id } });
    await tx.outboxMessage.deleteMany({ where: { claimId: claim.id } });
    await tx.claim.delete({ where: { id: claim.id } });

    await writeAudit(tx, {
      action: 'DRAFT_DELETED',
      actor: actorFromUser(user),
      claimId: claim.id,
      entityType: 'Claim',
      entityId: claim.id,
      before: { status: 'DRAFT', wizardStep: claim.wizardStep, documents: documents.length },
      detail: `Unfinished claim deleted by its owner; ${documents.length} document(s) removed (request ${requestId})`,
    });
  });

  // The database change is permanent now; remove the files from private storage.
  await Promise.all(documents.map((document) => removeStoredFile(document.storedName)));
}
