/**
 * ============================================================
 * FILE: server/src/routes/documents.ts
 * PURPOSE: Upload, list and download the documents of a claim.
 * USED BY: server/src/app.ts (mounted at /api/claims).
 * HOW IT WORKS (plain English): UPLOAD: the permission gate checks the role, the claim is loaded
 *   only if it belongs to the customer and is a draft (or is waiting for the customer's reply
 *   to a request for information), and ONLY THEN is the file read (limited to 5 MB, one file).
 *   In the second case the file must say which open request it answers. LIST and DOWNLOAD: the claim is looked up with the same
 *   visibility rule as everywhere else (customers see their own, staff see submitted claims);
 *   anything else is "not found" and is audited. Every download writes an audit entry.
 * RELATED REQUIREMENT: Section 5.3 (documents); Section 5.2 (ownership); Section 5.4 (audit)
 * ============================================================
 */

import { access } from 'node:fs/promises';
import {
  MAX_UPLOAD_BYTES,
  claimDocumentParamsSchema,
  claimIdParamsSchema,
  uploadFieldsSchema,
} from '@claimtrack/shared';
import type { Request, Response } from 'express';
import { Router } from 'express';
import multer from 'multer';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { claimScope, claimViewerFor } from '../auth/claimAccess';
import { loadOwnClaim } from '../claims/ownClaim';
import { prisma } from '../db/prisma';
import { storedFilePath } from '../documents/storage';
import { uploadDocument } from '../documents/uploadDocument';
import { AppError, conflict, notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { auditPermissionDenied, requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow } from '../middleware/validate';
import { deleteDocument } from '../documents/deleteDocument';

export const documentsRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

/**
 * Customers may add documents while the claim is a draft, or while it waits for their answer to a
 * request for information. (uploadDocument.ts decides which request a file may be linked to, and
 * deleteDocument.ts lets a customer remove only files from a draft or from the OPEN request.)
 */
const UPLOAD_ALLOWED_STATUSES: readonly string[] = ['DRAFT', 'INFORMATION_REQUESTED'];

// ------------------------------------------------------------
// SECTION 1: Receiving the file
// What it does: reads ONE file of at most 5 MB into memory (nothing touches the disk yet), then
//   our own code decides whether it is acceptable. Multer's complaints become our error shape.
// ------------------------------------------------------------
const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 6 },
}).single('file');

function receiveFile(req: Request, res: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    uploader(req, res, (error: unknown) => {
      if (!error) return resolve();
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return reject(
            new AppError(413, 'PAYLOAD_TOO_LARGE', 'That file is larger than 5 MB.', {
              file: ['That file is larger than 5 MB.'],
            }),
          );
        }
        const message =
          error.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Please send exactly one file, in a field called "file".'
            : 'We could not read that upload.';
        return reject(new AppError(400, 'VALIDATION_ERROR', message, { file: [message] }));
      }
      reject(error);
    });
  });
}

// ------------------------------------------------------------
// SECTION 2: Finding a claim the signed-in person may see
// ------------------------------------------------------------
async function findVisibleClaim(req: Request, res: Response, id: string) {
  const user = requireUser(req);
  const viewer = claimViewerFor(user);
  if (!viewer) throw notFound('We could not find that claim.'); // this role never sees claim contents
  const claim = await prisma.claim.findFirst({
    where: { AND: [{ id }, claimScope(viewer)] }, // the visibility rule is part of the query
    select: { id: true, reference: true },
  });
  if (!claim) {
    const exists = await prisma.claim.findUnique({ where: { id }, select: { id: true } });
    if (exists)
      await auditPermissionDenied(
        user,
        res,
        'Tried to open the documents of a claim they cannot access',
        id,
      );
    throw notFound('We could not find that claim.');
  }
  return { user, claim };
}

// ------------------------------------------------------------
// SECTION 3: Upload
// ------------------------------------------------------------
documentsRouter.post(
  '/:id/documents',
  requirePermission('document:upload:own'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { user, claim, typeCode } = await loadOwnClaim(req, res, id); // ownership first, before reading any bytes
    if (!UPLOAD_ALLOWED_STATUSES.includes(claim.status)) {
      throw conflict('Documents can no longer be added to this claim here.');
    }

    await receiveFile(req, res);
    if (!req.file) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Please choose a file to upload.', {
        file: ['Please choose a file to upload.'],
      });
    }

    // Form fields arrive as text; an empty field means "not given".
    const fields = (req.body as Record<string, unknown> | undefined) ?? {};
    const given = (value: unknown): unknown => (value === '' ? undefined : value);
    const { requiredDocumentId, informationRequestId } = parseOrThrow(uploadFieldsSchema, {
      requiredDocumentId: given(fields.requiredDocumentId),
      informationRequestId: given(fields.informationRequestId),
    });

    const document = await uploadDocument({
      user,
      claim,
      typeCode,
      file: { originalname: req.file.originalname, buffer: req.file.buffer },
      requiredDocumentId,
      informationRequestId,
      requestId: requestIdOf(res.locals),
    });
    res.status(201).json({ document });
  }),
);

// ------------------------------------------------------------
// SECTION 4: List
// What it does: file details only; the storage name and checksum are never sent out.
// ------------------------------------------------------------
documentsRouter.get(
  '/:id/documents',
  requirePermission('claim:view:own', 'claim:view:any'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    await findVisibleClaim(req, res, id);

    const documents = await prisma.claimDocument.findMany({
      where: { claimId: id },
      orderBy: { createdAt: 'asc' },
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
    res.json({ documents });
  }),
);

// ------------------------------------------------------------
// SECTION 5: Download
// ------------------------------------------------------------
documentsRouter.get(
  '/:id/documents/:documentId/download',
  requirePermission('claim:view:own', 'claim:view:any'),
  asyncHandler(async (req, res, next) => {
    const { id, documentId } = parseOrThrow(claimDocumentParamsSchema, req.params);
    const { user, claim } = await findVisibleClaim(req, res, id);

    // The document must belong to THIS claim (a document id from another claim finds nothing).
    const document = await prisma.claimDocument.findFirst({
      where: { id: documentId, claimId: id },
      select: { id: true, originalName: true, storedName: true },
    });
    if (!document) throw notFound('We could not find that document.');

    const filePath = storedFilePath(document.storedName);
    try {
      await access(filePath);
    } catch {
      throw notFound('This document is not available right now.');
    }

    await writeAudit(prisma, {
      action: 'DOCUMENT_DOWNLOADED',
      actor: actorFromUser(user),
      claimId: id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'ClaimDocument',
      entityId: document.id,
      detail: `Downloaded "${document.originalName}" (request ${requestIdOf(res.locals)})`,
    });

    // "attachment" makes the browser save the file instead of opening it; the headers stop it
    // from guessing the type or running anything inside.
    res.download(
      filePath,
      document.originalName,
      {
        dotfiles: 'allow',
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'",
        },
      },
      (error) => {
        if (error && !res.headersSent) next(error);
      },
    );
  }),
);

// ------------------------------------------------------------
// SECTION 6: Remove a document (from a draft, or from the open request for information)
// ------------------------------------------------------------
documentsRouter.delete(
  '/:id/documents/:documentId',
  requirePermission('document:upload:own'),
  asyncHandler(async (req, res) => {
    const { id, documentId } = parseOrThrow(claimDocumentParamsSchema, req.params);
    const { user, claim } = await loadOwnClaim(req, res, id);
    if (!UPLOAD_ALLOWED_STATUSES.includes(claim.status)) {
      throw conflict('Documents can no longer be removed from this claim.');
    }

    await deleteDocument({ user, claim, documentId, requestId: requestIdOf(res.locals) });
    res.status(204).end();
  }),
);
