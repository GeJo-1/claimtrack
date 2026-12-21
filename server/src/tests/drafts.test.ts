/**
 * ============================================================
 * FILE: server/src/tests/drafts.test.ts
 * PURPOSE: Proves the draft clean-up rules: deleting drafts and their documents, who may do it,
 *   that submitted claims are untouchable, and the limit on unfinished claims.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): new customers create drafts, attach documents and delete them,
 *   and we check the database, the stored files and the audit log each time. Other people,
 *   officers and signed-out visitors try the same and are turned away. A submitted claim
 *   refuses deletion. A customer who reaches the limit cannot start another draft.
 * RELATED REQUIREMENT: Section 5.3 (wizard); Section 5.4 (audit); Section 5.5 (data minimisation)
 * ============================================================
 */

import { access, rm } from 'node:fs/promises';
import { CSRF_HEADER_NAME, MAX_OPEN_DRAFTS } from '@claimtrack/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { storedFilePath } from '../documents/storage';
import { app, DEMO_PASSWORD, EMAILS, prisma, signIn, type Session } from './helpers';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };
const pdf = (note = ''): Buffer =>
  Buffer.from(`%PDF-1.4\n% ClaimTrack test document ${note}\n%%EOF\n`);

let owner: Session;
let capped: Session;
let other: Session;
let officer: Session;

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const del = (s: Session, url: string) => s.agent.delete(url).set(CSRF_HEADER_NAME, s.csrfToken);

async function registerCustomer(label: string): Promise<Session> {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Test',
    lastName: label,
    email: `${label}.${Date.now()}@claimtrack.demo`,
    phone: '024 555 0103',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201) throw new Error(`Could not register ${label} (status ${res.status}).`);
  return { agent, csrfToken: res.body.csrfToken as string };
}

const startDraft = async (s: Session, type = 'MOTOR_OWN_DAMAGE'): Promise<string> =>
  (await post(s, '/api/claims', { claimType: type })).body.claim.id as string;

/** Uploads a small PDF to a draft; returns the document's id. */
async function addDocument(s: Session, claimId: string, name: string): Promise<string> {
  const res = await s.agent
    .post(`/api/claims/${claimId}/documents`)
    .set(CSRF_HEADER_NAME, s.csrfToken)
    .attach('file', pdf(name), { filename: name });
  if (res.status !== 201) throw new Error(`Upload failed (status ${res.status}).`);
  return res.body.document.id as string;
}

const fileExists = async (storedName: string): Promise<boolean> =>
  access(storedFilePath(storedName)).then(
    () => true,
    () => false,
  );

beforeAll(async () => {
  owner = await registerCustomer('drafts-owner');
  capped = await registerCustomer('drafts-capped');
  [other, officer] = await Promise.all([signIn(EMAILS.customer), signIn(EMAILS.officer)]);
});

afterAll(async () => {
  // Remove the files of any test documents still on record (the database itself is rebuilt each run).
  const left = await prisma.claimDocument.findMany({
    where: { originalName: { startsWith: 'test-' } },
    select: { storedName: true },
  });
  await Promise.all(left.map((d) => rm(storedFilePath(d.storedName), { force: true })));
});

// ============================================================
describe('removing a document from a draft', () => {
  it('removes the record and the stored file, and audits it', async () => {
    const claimId = await startDraft(owner);
    const documentId = await addDocument(owner, claimId, 'test-remove-me.pdf');
    const { storedName } = await prisma.claimDocument.findUniqueOrThrow({
      where: { id: documentId },
    });
    expect(await fileExists(storedName)).toBe(true);

    const res = await del(owner, `/api/claims/${claimId}/documents/${documentId}`);
    expect(res.status).toBe(204);
    expect(await prisma.claimDocument.count({ where: { id: documentId } })).toBe(0);
    expect(await fileExists(storedName)).toBe(false);
    expect(await prisma.auditLog.count({ where: { action: 'DOCUMENT_DELETED', claimId } })).toBe(1);
  });

  it('turns away other people, and a document id from a different claim', async () => {
    const claimId = await startDraft(owner);
    const otherClaimId = await startDraft(owner);
    const documentId = await addDocument(owner, claimId, 'test-keep-me.pdf');
    const url = `/api/claims/${claimId}/documents/${documentId}`;

    expect((await request(app).delete(url)).status).toBe(401);
    expect((await del(officer, url)).status).toBe(403);
    expect((await del(other, url)).status).toBe(404);
    expect((await del(owner, `/api/claims/${otherClaimId}/documents/${documentId}`)).status).toBe(
      404,
    );
    expect(await prisma.claimDocument.count({ where: { id: documentId } })).toBe(1);
  });
});

// ============================================================
describe('deleting a draft', () => {
  it('removes the claim, its documents, files and timeline, and keeps an audit entry', async () => {
    const claimId = await startDraft(owner);
    const documentId = await addDocument(owner, claimId, 'test-draft-file.pdf');
    const { storedName } = await prisma.claimDocument.findUniqueOrThrow({
      where: { id: documentId },
    });

    const res = await del(owner, `/api/claims/${claimId}`);
    expect(res.status).toBe(204);

    expect(await prisma.claim.count({ where: { id: claimId } })).toBe(0);
    expect(await prisma.claimDocument.count({ where: { claimId } })).toBe(0);
    expect(await prisma.claimEvent.count({ where: { claimId } })).toBe(0);
    expect(await fileExists(storedName)).toBe(false);
    expect(await prisma.auditLog.count({ where: { action: 'DRAFT_DELETED', claimId } })).toBe(1);

    const list = await owner.agent.get('/api/claims');
    expect((list.body.claims as { id: string }[]).some((c) => c.id === claimId)).toBe(false);
    expect((await del(owner, `/api/claims/${claimId}`)).status).toBe(404); // already gone
  });

  it('turns away other people, and audits the attempt', async () => {
    const claimId = await startDraft(owner);
    const url = `/api/claims/${claimId}`;

    expect((await request(app).delete(url)).status).toBe(401);
    expect((await del(officer, url)).status).toBe(403);
    expect((await del(other, url)).status).toBe(404);
    expect(await prisma.claim.count({ where: { id: claimId } })).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'PERMISSION_DENIED', claimId } }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('refuses to delete a submitted claim, or to remove its documents', async () => {
    const claimId = await startDraft(owner);
    const documentId = await addDocument(owner, claimId, 'test-submitted.pdf');
    await put(owner, `/api/claims/${claimId}/incident`, {
      policyNumber: 'MTR-88002',
      incidentDate: yesterday,
      incidentLocation: 'Kasoa',
    });
    await put(owner, `/api/claims/${claimId}/details`, {
      incidentDescription: 'A tree branch fell on the roof of my parked car during the storm.',
      estimatedLossGhs: 2200,
      vehicleRegistration: 'GN 5521-25',
    });
    expect((await post(owner, `/api/claims/${claimId}/submit`, TICKS)).status).toBe(200);

    expect((await del(owner, `/api/claims/${claimId}`)).status).toBe(409);
    expect((await del(owner, `/api/claims/${claimId}/documents/${documentId}`)).status).toBe(409);
    expect(await prisma.claim.count({ where: { id: claimId } })).toBe(1);
    expect(await prisma.claimDocument.count({ where: { id: documentId } })).toBe(1);
  });
});

// ============================================================
describe('the limit on unfinished claims', () => {
  it(`allows ${MAX_OPEN_DRAFTS} drafts, refuses another, and allows one again after a delete`, async () => {
    const ids: string[] = [];
    for (let i = 0; i < MAX_OPEN_DRAFTS; i++) ids.push(await startDraft(capped));

    const sixth = await post(capped, '/api/claims', { claimType: 'FIRE_PROPERTY' });
    expect(sixth.status).toBe(409);

    expect((await del(capped, `/api/claims/${ids[0]}`)).status).toBe(204);
    expect((await post(capped, '/api/claims', { claimType: 'FIRE_PROPERTY' })).status).toBe(201);
  });
});
