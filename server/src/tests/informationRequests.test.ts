/**
 * ============================================================
 * FILE: server/src/tests/informationRequests.test.ts
 * PURPOSE: Proves the customer's side of "the officer asked for more information": who sees the
 *   request, who may answer it, which files may be attached, and what an answer changes.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): a brand new customer submits a claim. The test then plays the
 *   officer's part directly in the database (the officer screens arrive in Stage 5): the claim is
 *   set to "Information requested" with an open request. After that the customer's side is
 *   exercised through the real API: seeing the request, being refused wrong or empty replies,
 *   attaching files only to the open request, and finally sending the reply, which must move the
 *   claim back to review, mark the request answered, add a timeline line and an audit entry, and
 *   notify the assigned officer. A second reply must be refused.
 * RELATED REQUIREMENT: Section 5.3 (information requests); Section 5.2 (ownership); Section 9 (tests)
 * ============================================================
 */

import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { CSRF_HEADER_NAME, INFO_RESPONSE_MAX_LENGTH } from '@claimtrack/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { storedFilePath } from '../documents/storage';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

// ---------- Sample files (all synthetic) ----------
const pdf = (note = ''): Buffer =>
  Buffer.from(`%PDF-1.4\n% ClaimTrack information request test ${note}\n%%EOF\n`);

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };

let owner: Session;
let other: Session;
let officer: Session;
let officerId = '';
let claimId = '';
let reference = '';
let requestId = '';
let secondRequestId = ''; // an open request on ANOTHER claim of the same customer
let originalDocId = ''; // a file sent with the original submission
let replyDocId = ''; // a file added for the open request

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

const upload = (
  s: Session,
  id: string,
  file: Buffer,
  name: string,
  fields: Record<string, string> = {},
) => {
  let req = s.agent.post(`/api/claims/${id}/documents`).set(CSRF_HEADER_NAME, s.csrfToken);
  for (const [key, value] of Object.entries(fields)) req = req.field(key, value);
  return req.attach('file', file, { filename: name });
};

const respondUrl = (id: string, informationRequestId: string) =>
  `/api/claims/${id}/information-requests/${informationRequestId}/respond`;

/** A complete motor claim, submitted. Returns its id and reference. */
async function submittedClaim(session: Session) {
  const created = await post(session, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  const id = created.body.claim.id as string;
  await put(session, `/api/claims/${id}/incident`, {
    policyNumber: 'MTR-88002',
    incidentDate: yesterday,
    incidentLocation: 'Kumasi',
  });
  await put(session, `/api/claims/${id}/details`, {
    incidentDescription: 'Another car reversed into my parked car outside the market.',
    estimatedLossGhs: 2400,
    vehicleRegistration: 'AS 4321-23',
  });
  return id;
}

/** Plays the officer: the claim waits for the customer, with one open request. */
async function askForInformation(id: string): Promise<string> {
  await prisma.claim.update({
    where: { id },
    data: {
      status: 'INFORMATION_REQUESTED',
      assignedOfficerId: officerId,
      statusChangedAt: new Date(),
    },
  });
  const created = await prisma.informationRequest.create({
    data: {
      claimId: id,
      requestedById: officerId,
      message: 'Please send the police report and two clear photos of the damage.',
      requestedItems: ['Police report', 'Two photos of the damage'],
      replyByDate: new Date(Date.now() + 3 * 86_400_000),
    },
    select: { id: true },
  });
  return created.id;
}

beforeAll(async () => {
  // A brand new customer, so this test never disturbs the seeded demo customers.
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Esi',
    lastName: 'Quarshie',
    email: `inforequest.${Date.now()}@claimtrack.demo`,
    phone: '024 555 0103',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  owner = { agent, csrfToken: res.body.csrfToken as string };
  [other, officer] = await Promise.all([signIn(EMAILS.customer), signIn(EMAILS.officer)]);
  officerId = (
    await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.officer }, select: { id: true } })
  ).id;

  // Claim one: a file is sent with the submission, then the officer asks for more.
  claimId = await submittedClaim(owner);
  const original = await upload(owner, claimId, pdf('original'), 'test-ir-original.pdf');
  originalDocId = original.body.document.id as string;
  const submitted = await post(owner, `/api/claims/${claimId}/submit`, TICKS);
  if (submitted.status !== 200)
    throw new Error(`Could not submit the claim (${submitted.status}).`);
  reference = submitted.body.claim.reference as string;
  requestId = await askForInformation(claimId);

  // Claim two: its own open request, used to prove a request id cannot cross claims.
  const secondId = await submittedClaim(owner);
  await post(owner, `/api/claims/${secondId}/submit`, TICKS);
  secondRequestId = await askForInformation(secondId);
});

afterAll(async () => {
  // The database is rebuilt on every run, but the files are real: remove the ones created here.
  const files = await prisma.claimDocument.findMany({
    where: { originalName: { startsWith: 'test-ir-' } },
    select: { storedName: true },
  });
  await Promise.all(files.map((f) => rm(storedFilePath(f.storedName), { force: true })));
});

// ============================================================
describe('seeing the request', () => {
  it('shows the open request to the owner, without saying which officer asked', async () => {
    const res = await owner.agent.get(`/api/claims/${claimId}`);
    expect(res.status).toBe(200);
    const open = res.body.claim.informationRequests as {
      id: string;
      message: string;
      requestedItems: string[];
      replyByDate: string | null;
    }[];
    expect(open).toHaveLength(1);
    expect(open[0]?.id).toBe(requestId);
    expect(open[0]?.message).toContain('police report');
    expect(open[0]?.requestedItems).toEqual(['Police report', 'Two photos of the damage']);
    expect(open[0]?.replyByDate).toBeTruthy();
    expect(JSON.stringify(open)).not.toContain('requestedBy');
  });

  it('keeps the claim, and so the request, from other customers', async () => {
    expect((await other.agent.get(`/api/claims/${claimId}`)).status).toBe(404);
  });
});

// ============================================================
describe('who may answer', () => {
  it('needs a signed-in customer', async () => {
    expect((await request(app).post(respondUrl(claimId, requestId)).send({})).status).toBe(401);
    expect((await post(officer, respondUrl(claimId, requestId), { response: 'x' })).status).toBe(
      403,
    );
  });

  it('refuses another customer, and leaves the request open', async () => {
    const res = await post(other, respondUrl(claimId, requestId), {
      response: 'I am not the owner.',
    });
    expect(res.status).toBe(404);
    const row = await prisma.informationRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(row.status).toBe('OPEN');
  });

  it('refuses a request id that belongs to a different claim', async () => {
    const res = await post(owner, respondUrl(claimId, secondRequestId), {
      response: 'Wrong claim.',
    });
    expect(res.status).toBe(404);
    const row = await prisma.informationRequest.findUniqueOrThrow({
      where: { id: secondRequestId },
    });
    expect(row.status).toBe('OPEN');
  });

  it('refuses ids that are not ids', async () => {
    const res = await post(owner, respondUrl(claimId, 'not-an-id'), { response: 'Hello.' });
    expect(res.status).toBe(400);
  });
});

// ============================================================
describe('what a reply must contain', () => {
  it('refuses an empty reply, a reply of only spaces, and one that is too long', async () => {
    const empty = await post(owner, respondUrl(claimId, requestId), { response: '' });
    expect(empty.status).toBe(400);
    expect(fieldErrors(empty.body).response).toBeTruthy();

    const spaces = await post(owner, respondUrl(claimId, requestId), { response: '     ' });
    expect(spaces.status).toBe(400);

    const tooLong = await post(owner, respondUrl(claimId, requestId), {
      response: 'a'.repeat(INFO_RESPONSE_MAX_LENGTH + 1),
    });
    expect(tooLong.status).toBe(400);

    const claim = await prisma.claim.findUniqueOrThrow({ where: { id: claimId } });
    expect(claim.status).toBe('INFORMATION_REQUESTED'); // nothing changed
  });
});

// ============================================================
describe('files for the reply', () => {
  it('refuses a file that does not say which request it answers', async () => {
    const res = await upload(owner, claimId, pdf('no link'), 'test-ir-no-link.pdf');
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).informationRequestId).toBeTruthy();
  });

  it('refuses a request id that is not open on this claim', async () => {
    const unknown = await upload(owner, claimId, pdf('unknown'), 'test-ir-unknown.pdf', {
      informationRequestId: randomUUID(),
    });
    expect(unknown.status).toBe(400);
    const elsewhere = await upload(owner, claimId, pdf('elsewhere'), 'test-ir-elsewhere.pdf', {
      informationRequestId: secondRequestId,
    });
    expect(elsewhere.status).toBe(400);
  });

  it('stores a file linked to the open request, and lists it as such', async () => {
    const res = await upload(owner, claimId, pdf('police report'), 'test-ir-police.pdf', {
      informationRequestId: requestId,
    });
    expect(res.status).toBe(201);
    replyDocId = res.body.document.id as string;
    expect(res.body.document.informationRequestId).toBe(requestId);

    const list = await owner.agent.get(`/api/claims/${claimId}/documents`);
    const files = list.body.documents as { id: string; informationRequestId: string | null }[];
    expect(files.find((f) => f.id === replyDocId)?.informationRequestId).toBe(requestId);
    expect(files.find((f) => f.id === originalDocId)?.informationRequestId).toBeNull();
  });

  it('lets the customer remove a file they added for the request, but not an earlier one', async () => {
    const extra = await upload(owner, claimId, pdf('mistake'), 'test-ir-mistake.pdf', {
      informationRequestId: requestId,
    });
    const extraId = extra.body.document.id as string;
    const removed = await owner.agent
      .delete(`/api/claims/${claimId}/documents/${extraId}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken);
    expect(removed.status).toBe(204);
    expect(await prisma.claimDocument.count({ where: { id: extraId } })).toBe(0);

    const refused = await owner.agent
      .delete(`/api/claims/${claimId}/documents/${originalDocId}`)
      .set(CSRF_HEADER_NAME, owner.csrfToken);
    expect(refused.status).toBe(409);
    expect(await prisma.claimDocument.count({ where: { id: originalDocId } })).toBe(1);
  });
});

// ============================================================
describe('sending the reply', () => {
  it('moves the claim back to review and records everything', async () => {
    const res = await post(owner, respondUrl(claimId, requestId), {
      response: '  The police report and photos are attached.  ',
    });
    expect(res.status).toBe(200);
    expect(res.body.claim).toEqual({ id: claimId, status: 'UNDER_REVIEW' });

    // The request is answered, with the customer's words (trimmed) and a time.
    const row = await prisma.informationRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(row.status).toBe('RESPONDED');
    expect(row.response).toBe('The police report and photos are attached.');
    expect(row.respondedAt).not.toBeNull();

    // The claim is back in review.
    const claim = await prisma.claim.findUniqueOrThrow({ where: { id: claimId } });
    expect(claim.status).toBe('UNDER_REVIEW');

    // The customer's timeline has the line, with the status change.
    const event = await prisma.claimEvent.findFirstOrThrow({
      where: { claimId, type: 'INFO_RESPONDED' },
    });
    expect(event.visibleToCustomer).toBe(true);
    expect(event.fromStatus).toBe('INFORMATION_REQUESTED');
    expect(event.toStatus).toBe('UNDER_REVIEW');

    // The audit log has one entry, without the reply text.
    const audits = await prisma.auditLog.findMany({
      where: { action: 'INFO_RESPONDED', claimId },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.claimReference).toBe(reference);
    expect(audits[0]?.detail).toContain('1 file(s)');
    expect(String(audits[0]?.detail)).not.toContain('police report and photos');

    // The assigned officer is told.
    expect(await prisma.notification.count({ where: { userId: officerId, claimId } })).toBe(1);
  });

  it('refuses a second reply to the same request', async () => {
    const res = await post(owner, respondUrl(claimId, requestId), { response: 'Again.' });
    expect(res.status).toBe(409);
    expect(errorCode(res.body)).toBe('CONFLICT');
    expect(await prisma.auditLog.count({ where: { action: 'INFO_RESPONDED', claimId } })).toBe(1);
  });

  it('closes uploads again once the reply is sent', async () => {
    const res = await upload(owner, claimId, pdf('too late'), 'test-ir-late.pdf', {
      informationRequestId: requestId,
    });
    expect(res.status).toBe(409);
  });

  it('no longer shows a request, and shows the reply on the timeline', async () => {
    const res = await owner.agent.get(`/api/claims/${claimId}`);
    expect(res.body.claim.status).toBe('UNDER_REVIEW');
    expect(res.body.claim.informationRequests).toEqual([]);
    const types = (res.body.claim.events as { type: string }[]).map((e) => e.type);
    expect(types).toContain('INFO_RESPONDED');
  });

  it('left the other claim and its open request alone', async () => {
    const row = await prisma.informationRequest.findUniqueOrThrow({
      where: { id: secondRequestId },
    });
    expect(row.status).toBe('OPEN');
  });
});
