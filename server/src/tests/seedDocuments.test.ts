/**
 * ============================================================
 * FILE: server/src/tests/seedDocuments.test.ts
 * PURPOSE: Proves the demo claims come with real, valid documents.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): looks at the documents the seed created (not the ones other tests
 *   upload): every record must have a real file on disk whose type, size and fingerprint match;
 *   claims waiting for information must still be missing a document; and an officer can
 *   download one from a submitted claim.
 * RELATED REQUIREMENT: Section 10 (demo data); Section 5.3 (documents)
 * ============================================================
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DOCUMENT_KINDS } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { detectDocumentKind } from '../documents/fileType';
import { storedFilePath } from '../documents/storage';
import { EMAILS, prisma, signIn } from './helpers';

const seeded = { originalName: { not: { startsWith: 'test-' } } };

describe('demo documents', () => {
  it('have real files that match their records', async () => {
    const documents = await prisma.claimDocument.findMany({
      where: seeded,
      select: { storedName: true, mimeType: true, sizeBytes: true, checksumSha256: true },
    });
    expect(documents.length).toBeGreaterThan(50);

    for (const document of documents) {
      const bytes = await readFile(storedFilePath(document.storedName));
      const kind = detectDocumentKind(bytes);
      expect(kind ? DOCUMENT_KINDS[kind].mime : null).toBe(document.mimeType);
      expect(bytes.length).toBe(document.sizeBytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(document.checksumSha256);
    }
  });

  it('leave every claim that is waiting for information short of a required document', async () => {
    const claims = await prisma.claim.findMany({
      where: { status: 'INFORMATION_REQUESTED' },
      select: {
        documents: { select: { requiredDocumentId: true } },
        claimType: {
          select: { requiredDocuments: { where: { isRequired: true }, select: { id: true } } },
        },
      },
    });
    expect(claims.length).toBeGreaterThan(0);
    for (const claim of claims) {
      const provided = new Set(claim.documents.map((d) => d.requiredDocumentId));
      expect(claim.claimType.requiredDocuments.some((item) => !provided.has(item.id))).toBe(true);
    }
  });

  it('can be downloaded by an officer from a submitted claim', async () => {
    const document = await prisma.claimDocument.findFirstOrThrow({
      where: { ...seeded, claim: { status: 'UNDER_REVIEW' } },
      select: { id: true, claimId: true, mimeType: true },
    });
    const officer = await signIn(EMAILS.officer);
    const res = await officer.agent
      .get(`/api/claims/${document.claimId}/documents/${document.id}/download`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(document.mimeType);
    expect(detectDocumentKind(res.body as Buffer)).not.toBeNull();
  });
});
