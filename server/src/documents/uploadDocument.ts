/**
 * ============================================================
 * FILE: server/src/documents/uploadDocument.ts
 * PURPOSE: Checks an uploaded file and, if it is safe, stores it and records it.
 * USED BY: the upload route.
 * HOW IT WORKS (plain English): 0) a draft takes plain files; a claim waiting for the customer's
 *   reply takes files ONLY for the request for information that is still open (and says which)
 *   1) the claim must not already be full 2) we look inside the
 *   file to see what it really is, and refuse anything that is not a PDF, JPEG or PNG
 *   3) the file name must agree with the contents 4) a checklist item, if given, must belong
 *   to this claim's type 5) the file is saved under a random name 6) in ONE transaction we
 *   record the document, a timeline entry and the audit entry. If the database part fails,
 *   the saved file is removed again.
 * RELATED REQUIREMENT: Section 5.3 (documents); Section 5.4 (audit); Section 5.1 (secure upload)
 * ============================================================
 */

import { createHash } from 'node:crypto';
import {
  DOCUMENT_KINDS,
  MAX_DOCUMENTS_PER_CLAIM,
  extensionOf,
  type AuthUser,
  type ClaimTypeCode,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import type { OwnClaim } from '../claims/ownClaim';
import { prisma } from '../db/prisma';
import { AppError, conflict } from '../errors/AppError';
import { cleanFileName, detectDocumentKind, nameMatchesKind, storedExtension } from './fileType';
import { removeStoredFile, saveFile } from './storage';

// ------------------------------------------------------------
// SECTION 1: Upload
// ------------------------------------------------------------
export type UploadedDocument = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  requiredDocumentId: string | null;
  informationRequestId: string | null;
  createdAt: Date;
};

const refuse = (field: string, message: string): AppError =>
  new AppError(400, 'VALIDATION_ERROR', message, { [field]: [message] });

/** Takes who is uploading, the claim, the file and the request ID; returns the saved document's details. */
export async function uploadDocument(input: {
  user: AuthUser;
  claim: OwnClaim;
  typeCode: ClaimTypeCode;
  file: { originalname: string; buffer: Buffer };
  requiredDocumentId: string | undefined;
  /** The open request for information this file answers (needed when the claim is waiting for a reply). */
  informationRequestId: string | undefined;
  requestId: string;
}): Promise<UploadedDocument> {
  const { user, claim, typeCode, file, requiredDocumentId, informationRequestId, requestId } =
    input;

  // 0. What is this upload for? A draft takes plain files. A claim waiting for the customer takes
  //    files only for its OPEN request. (If the reply is sent a split second later than this check,
  //    the file simply stays on the claim; officers can see it either way.)
  if (claim.status === 'INFORMATION_REQUESTED') {
    if (!informationRequestId)
      throw refuse(
        'informationRequestId',
        'Please add files from the request for information on your claim page.',
      );
    const open = await prisma.informationRequest.count({
      where: { id: informationRequestId, claimId: claim.id, status: 'OPEN' },
    });
    if (open === 0)
      throw refuse('informationRequestId', 'That request for information is no longer open.');
  } else if (informationRequestId) {
    throw refuse(
      'informationRequestId',
      'Files can be linked to a request for information only while one is open.',
    );
  }

  // 1. Is there room?
  const existing = await prisma.claimDocument.count({ where: { claimId: claim.id } });
  if (existing >= MAX_DOCUMENTS_PER_CLAIM) {
    throw conflict(`This claim already has the maximum of ${MAX_DOCUMENTS_PER_CLAIM} documents.`);
  }

  // 2. What is the file REALLY? (the first bytes decide, not the name)
  const kind = detectDocumentKind(file.buffer);
  if (!kind)
    throw refuse('file', 'This file is not a PDF, JPG or PNG. Please choose one of those types.');

  // 3. Does the name agree with what is inside?
  const originalName = cleanFileName(file.originalname);
  if (!nameMatchesKind(originalName, kind)) {
    const ending = extensionOf(originalName) || 'none';
    throw refuse(
      'file',
      `The file name ends in ".${ending}" but the contents are a ${DOCUMENT_KINDS[kind].label}. Please check the file.`,
    );
  }

  // 4. A checklist item must belong to THIS claim's type.
  if (requiredDocumentId) {
    const belongs = await prisma.claimType.count({
      where: { code: typeCode, requiredDocuments: { some: { id: requiredDocumentId } } },
    });
    if (belongs === 0)
      throw refuse(
        'requiredDocumentId',
        'That checklist item does not belong to this type of claim.',
      );
  }

  // 5. Save the bytes under a random name; remember a fingerprint of them.
  const checksumSha256 = createHash('sha256').update(file.buffer).digest('hex');
  const storedName = await saveFile(file.buffer, storedExtension(kind));

  // 6. Record everything together, or remove the file again.
  try {
    return await prisma.$transaction(async (tx) => {
      const created = await tx.claimDocument.create({
        data: {
          claimId: claim.id,
          requiredDocumentId: requiredDocumentId ?? null,
          informationRequestId: informationRequestId ?? null,
          uploadedById: user.id,
          originalName,
          storedName,
          mimeType: DOCUMENT_KINDS[kind].mime,
          sizeBytes: file.buffer.length,
          checksumSha256,
        },
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          requiredDocumentId: true,
          informationRequestId: true,
          createdAt: true,
        },
      });

      await tx.claimEvent.create({
        data: {
          claimId: claim.id,
          type: 'DOCUMENT_ADDED',
          message: `You added a document: ${originalName}`,
          visibleToCustomer: true,
          actorId: user.id,
        },
      });

      await writeAudit(tx, {
        action: 'DOCUMENT_UPLOADED',
        actor: actorFromUser(user),
        claimId: claim.id,
        ...(claim.reference ? { claimReference: claim.reference } : {}),
        entityType: 'ClaimDocument',
        entityId: created.id,
        detail: `Uploaded "${originalName}" (${DOCUMENT_KINDS[kind].label}, ${file.buffer.length} bytes, sha256 ${checksumSha256.slice(0, 12)}…) (request ${requestId})`,
      });

      return created;
    });
  } catch (error) {
    await removeStoredFile(storedName);
    throw error;
  }
}
