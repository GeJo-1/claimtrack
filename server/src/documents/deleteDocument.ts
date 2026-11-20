/**
 * ============================================================
 * FILE: server/src/documents/deleteDocument.ts
 * PURPOSE: Removes one document from a draft claim.
 * USED BY: the delete route in server/src/routes/documents.ts
 * HOW IT WORKS (plain English): 1) the document must belong to this claim 2) in one transaction
 *   the record is deleted (only if the claim is still a draft) and a DOCUMENT_DELETED audit
 *   entry is written 3) then the stored file is removed from disk.
 * RELATED REQUIREMENT: Section 5.3 (documents); Section 5.4 (audit); Section 5.5 (data minimisation)
 * ============================================================
 */

import type { AuthUser } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import type { OwnClaim } from '../claims/ownClaim';
import { prisma } from '../db/prisma';
import { conflict, notFound } from '../errors/AppError';
import { removeStoredFile } from './storage';

/** Takes the owner, the draft, the document's id and the request ID; removes the document. */
export async function deleteDocument(input: {
  user: AuthUser;
  claim: OwnClaim;
  documentId: string;
  requestId: string;
}): Promise<void> {
  const { user, claim, documentId, requestId } = input;

  const document = await prisma.claimDocument.findFirst({
    where: { id: documentId, claimId: claim.id }, // a document id from another claim finds nothing
    select: { id: true, originalName: true, storedName: true },
  });
  if (!document) throw notFound('We could not find that document.');

  await prisma.$transaction(async (tx) => {
    const removed = await tx.claimDocument.deleteMany({
      where: { id: document.id, claim: { status: 'DRAFT' } }, // only while the claim is still a draft
    });
    if (removed.count === 0) throw conflict('Documents can no longer be removed from this claim.');

    await writeAudit(tx, {
      action: 'DOCUMENT_DELETED',
      actor: actorFromUser(user),
      claimId: claim.id,
      entityType: 'ClaimDocument',
      entityId: document.id,
      detail: `Removed "${document.originalName}" from an unfinished claim (request ${requestId})`,
    });
  });

  await removeStoredFile(document.storedName);
}
