/**
 * ============================================================
 * FILE: server/src/tests/staffWork.test.ts
 * PURPOSE: Proves the staff side of working a claim: internal notes, status changes and asking the
 *   customer for more information, including what the customer can and cannot see.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): a brand new customer submits four claims, so the seeded demo claims
 *   are never disturbed. Then the real API is used as an officer, a supervisor, the customer and
 *   an administrator. It checks: notes stay private (not in the customer's data, not in the audit
 *   text); only the officer handling a claim (or a supervisor) can change it; the state machine
 *   refuses illegal moves and sends decisions and information requests to their own flows; each
 *   change writes a customer timeline line, a customer notification and an audit entry; a request
 *   for information validates its date and items, moves the claim to "Information requested", can
 *   be answered by the customer (through the Stage 4 route) and can be withdrawn; and an approved
 *   claim can be taken through settlement to closed.
 *   Counts are checked only for claims created in this file, because other files share the database.
 * RELATED REQUIREMENT: Section 5.3 (status machine, internal notes, request information); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME, NOTE_MAX_LENGTH } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const inDays = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };
const STAMP = Date.now();

let customer: Session;
let officer: Session;
let supervisor: Session;
let admin: Session;
let officerId = '';
let supervisorId = '';
let customerId = '';
// A: notes and status steps. B: request information and the customer's reply.
// C: withdraw a request, then settlement. D: "not the handler" rules.
let A = { id: '', reference: '' };
let B = { id: '', reference: '' };
let C = { id: '', reference: '' };
let D = { id: '', reference: '' };
let draftId = '';

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};
const errorMessage = (body: unknown): string =>
  (body as { error?: { message?: string } }).error?.message ?? '';

const statusUrl = (id: string) => `/api/staff/claims/${id}/status`;
const takeUrl = (id: string) => `/api/staff/claims/${id}/take`;
const infoUrl = (id: string) => `/api/staff/claims/${id}/information-requests`;
const notesUrl = (id: string) => `/api/staff/claims/${id}/notes`;

async function draftClaim(session: Session): Promise<string> {
  const created = await post(session, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  const id = created.body.claim.id as string;
  await put(session, `/api/claims/${id}/incident`, {
    policyNumber: 'MTR-88004',
    incidentDate: yesterday,
    incidentLocation: 'Takoradi',
  });
  await put(session, `/api/claims/${id}/details`, {
    incidentDescription: 'A motorbike clipped my wing mirror at a junction.',
    estimatedLossGhs: 950,
    vehicleRegistration: 'WR 5678-23',
  });
  return id;
}

async function submittedClaim(session: Session) {
  const id = await draftClaim(session);
  const submitted = await post(session, `/api/claims/${id}/submit`, TICKS);
  if (submitted.status !== 200) throw new Error(`Could not submit a claim (${submitted.status}).`);
  return { id, reference: submitted.body.claim.reference as string };
}

/** Counts rows written for the customer or the audit log, for one claim. */
const notices = (claimId: string, type: 'STATUS_CHANGED' | 'INFO_REQUESTED') =>
  prisma.notification.count({ where: { userId: customerId, claimId, type } });
const audits = (claimId: string, action: 'STATUS_CHANGED' | 'INFO_REQUESTED' | 'NOTE_ADDED') =>
  prisma.auditLog.count({ where: { claimId, action } });

beforeAll(async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Yaa',
    lastName: `Work${String(STAMP).replace(/\d/g, (d) => 'abcdefghij'.charAt(Number(d)))}`, // letters only
    email: `staffwork.${STAMP}@claimtrack.demo`,
    phone: '024 555 0105',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  customer = { agent, csrfToken: res.body.csrfToken as string };
  customerId = (
    await prisma.user.findUniqueOrThrow({
      where: { email: `staffwork.${STAMP}@claimtrack.demo` },
      select: { id: true },
    })
  ).id;

  [officer, supervisor, admin] = await Promise.all([
    signIn(EMAILS.officer),
    signIn(EMAILS.supervisor),
    signIn(EMAILS.admin),
  ]);
  const people = await prisma.user.findMany({
    where: { email: { in: [EMAILS.officer, EMAILS.supervisor] } },
    select: { id: true, email: true },
  });
  officerId = people.find((p) => p.email === EMAILS.officer)?.id ?? '';
  supervisorId = people.find((p) => p.email === EMAILS.supervisor)?.id ?? '';

  A = await submittedClaim(customer);
  B = await submittedClaim(customer);
  C = await submittedClaim(customer);
  D = await submittedClaim(customer);
  draftId = await draftClaim(customer);
});

// ------------------------------------------------------------
// SECTION 1: Internal notes
// ------------------------------------------------------------
describe('internal notes', () => {
  const SECRET = `garage-called-${STAMP}`;

  it('lets any staff member add a note, which the customer can never see', async () => {
    const res = await post(officer, notesUrl(A.id), { body: `  Spoke to the ${SECRET}.  ` });
    expect(res.status).toBe(201);
    expect(res.body.note).toMatchObject({
      body: `Spoke to the ${SECRET}.`,
      author: { id: officerId },
    });

    // Staff see it in the workspace.
    const workspace = await supervisor.agent.get(`/api/staff/claims/${A.id}`);
    expect((workspace.body.claim.internalNotes as { body: string }[]).map((n) => n.body)).toEqual([
      `Spoke to the ${SECRET}.`,
    ]);

    // The customer's claim data never contains it, nor a "note added" timeline line.
    const mine = await customer.agent.get(`/api/claims/${A.id}`);
    expect(JSON.stringify(mine.body)).not.toContain(SECRET);
    const types = (mine.body.claim.events as { type: string }[]).map((e) => e.type);
    expect(types).not.toContain('NOTE_ADDED');

    // The audit log records that a note was added, not what it said.
    const entries = await prisma.auditLog.findMany({
      where: { claimId: A.id, action: 'NOTE_ADDED' },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.detail ?? '').not.toContain(SECRET);
    expect(entries[0]?.actorId).toBe(officerId);

    // A supervisor can add one too.
    const second = await post(supervisor, notesUrl(A.id), { body: 'Looks routine.' });
    expect(second.status).toBe(201);
    expect(await audits(A.id, 'NOTE_ADDED')).toBe(2);
  });

  it('refuses empty or very long notes, customers, administrators and drafts', async () => {
    const empty = await post(officer, notesUrl(A.id), { body: '   ' });
    expect(empty.status).toBe(400);
    expect(fieldErrors(empty.body).body).toBeTruthy();
    const tooLong = await post(officer, notesUrl(A.id), { body: 'x'.repeat(NOTE_MAX_LENGTH + 1) });
    expect(tooLong.status).toBe(400);

    expect((await post(customer, notesUrl(A.id), { body: 'Hello' })).status).toBe(403);
    expect((await post(admin, notesUrl(A.id), { body: 'Hello' })).status).toBe(403);
    expect((await post(officer, notesUrl(draftId), { body: 'Hello' })).status).toBe(404);
  });
});

// ------------------------------------------------------------
// SECTION 2: Who may change a claim
// ------------------------------------------------------------
describe('only the handler may change a claim', () => {
  it('refuses an officer who has not taken the claim, and records the refusal', async () => {
    const res = await post(officer, statusUrl(D.id), { toStatus: 'UNDER_REVIEW' });
    expect(res.status).toBe(403);
    const denied = await prisma.auditLog.count({
      where: { claimId: D.id, action: 'PERMISSION_DENIED', actorId: officerId },
    });
    expect(denied).toBe(1);

    const info = await post(officer, infoUrl(D.id), {
      message: 'Please send your licence.',
      requestedItems: ['Driving licence'],
    });
    expect(info.status).toBe(403);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: D.id },
      select: { status: true },
    });
    expect(stored.status).toBe('SUBMITTED');
  });

  it('lets a supervisor change a claim nobody has taken', async () => {
    const res = await post(supervisor, statusUrl(D.id), { toStatus: 'UNDER_REVIEW' });
    expect(res.status).toBe(200);
    expect(res.body.claim.status).toBe('UNDER_REVIEW');
  });

  it('refuses customers and administrators', async () => {
    for (const session of [customer, admin]) {
      expect((await post(session, statusUrl(D.id), { toStatus: 'ASSESSMENT' })).status).toBe(403);
      expect(
        (
          await post(session, infoUrl(D.id), {
            message: 'Hello',
            requestedItems: ['Something'],
          })
        ).status,
      ).toBe(403);
    }
  });
});

// ------------------------------------------------------------
// SECTION 3: Status changes
// ------------------------------------------------------------
describe('status changes', () => {
  it('moves a claim into review and tells the customer', async () => {
    expect((await post(officer, takeUrl(A.id))).status).toBe(200);
    // Submitting already sent the customer one "status changed" notice (the confirmation).
    const noticesBefore = await notices(A.id, 'STATUS_CHANGED');
    const res = await post(officer, statusUrl(A.id), { toStatus: 'UNDER_REVIEW' });
    expect(res.status).toBe(200);
    expect(res.body.claim).toEqual({ id: A.id, status: 'UNDER_REVIEW' });

    // Customer timeline line and notification.
    const mine = await customer.agent.get(`/api/claims/${A.id}`);
    expect(mine.body.claim.status).toBe('UNDER_REVIEW');
    const line = (
      mine.body.claim.events as { type: string; toStatus: string | null; message: string }[]
    ).find((e) => e.type === 'STATUS_CHANGED' && e.toStatus === 'UNDER_REVIEW');
    expect(line?.message).toMatch(/reviewed/);
    expect(await notices(A.id, 'STATUS_CHANGED')).toBe(noticesBefore + 1);

    // Audit entry with before and after.
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { claimId: A.id, action: 'STATUS_CHANGED' },
    });
    expect(entry.beforeValue).toEqual({ status: 'SUBMITTED' });
    expect(entry.afterValue).toEqual({ status: 'UNDER_REVIEW' });
    expect(entry.actorId).toBe(officerId);
  });

  it('refuses moves the state machine does not allow, changing nothing', async () => {
    for (const toStatus of ['SETTLEMENT_RECORDED', 'CLOSED', 'SUBMITTED', 'UNDER_REVIEW']) {
      const res = await post(officer, statusUrl(A.id), { toStatus });
      expect(res.status, toStatus).toBe(409);
      expect(errorCode(res.body)).toBe('INVALID_TRANSITION');
    }
    // Decisions and information requests have their own flows.
    for (const toStatus of ['APPROVED', 'DECLINED', 'DECISION_PENDING']) {
      const res = await post(officer, statusUrl(A.id), { toStatus });
      expect(res.status, toStatus).toBe(409);
      expect(errorCode(res.body)).toBe('INVALID_TRANSITION');
    }
    const info = await post(officer, statusUrl(A.id), { toStatus: 'INFORMATION_REQUESTED' });
    expect(info.status).toBe(409);
    expect(errorMessage(info.body)).toMatch(/Request information/);

    const bad = await post(officer, statusUrl(A.id), { toStatus: 'FINISHED' });
    expect(bad.status).toBe(400);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: A.id },
      select: { status: true },
    });
    expect(stored.status).toBe('UNDER_REVIEW');
    expect(await audits(A.id, 'STATUS_CHANGED')).toBe(1);
  });

  it('moves on to assessment, after which the plain control offers nothing more', async () => {
    const res = await post(officer, statusUrl(A.id), { toStatus: 'ASSESSMENT' });
    expect(res.status).toBe(200);

    const workspace = await officer.agent.get(`/api/staff/claims/${A.id}`);
    expect(workspace.body.claim.actions).toMatchObject({
      canWork: true,
      nextStatuses: [],
      canRequestInformation: true,
    });
    const refused = await post(officer, statusUrl(A.id), { toStatus: 'DECISION_PENDING' });
    expect(refused.status).toBe(409);
  });

  it('takes an approved claim through settlement to closed, stamping the dates', async () => {
    // The decision screens arrive in Part 5.3, so the test sets "approved" directly.
    await post(officer, takeUrl(C.id));
    await prisma.claim.update({ where: { id: C.id }, data: { status: 'APPROVED' } });

    const settled = await post(officer, statusUrl(C.id), { toStatus: 'SETTLEMENT_RECORDED' });
    expect(settled.status).toBe(200);
    const closed = await post(officer, statusUrl(C.id), { toStatus: 'CLOSED' });
    expect(closed.status).toBe(200);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: C.id },
      select: { status: true, settlementRecordedAt: true, closedAt: true },
    });
    expect(stored.status).toBe('CLOSED');
    expect(stored.settlementRecordedAt).toBeInstanceOf(Date);
    expect(stored.closedAt).toBeInstanceOf(Date);

    const again = await post(officer, statusUrl(C.id), { toStatus: 'UNDER_REVIEW' });
    expect(again.status).toBe(409);
  });
});

// ------------------------------------------------------------
// SECTION 4: Asking the customer for information
// ------------------------------------------------------------
describe('request information', () => {
  const REQUEST = {
    message: 'Please send the police report and two photos of the damage.',
    requestedItems: ['Police report', 'Two photos of the damage'],
  };

  it('needs the claim to be under review or in assessment', async () => {
    await post(officer, takeUrl(B.id));
    const tooEarly = await post(officer, infoUrl(B.id), REQUEST); // still "Submitted"
    expect(tooEarly.status).toBe(409);
    expect(errorCode(tooEarly.body)).toBe('INVALID_TRANSITION');
    expect((await post(officer, statusUrl(B.id), { toStatus: 'UNDER_REVIEW' })).status).toBe(200);
  });

  it('refuses a missing message or items, and dates that are wrong', async () => {
    const noItems = await post(officer, infoUrl(B.id), { ...REQUEST, requestedItems: [] });
    expect(noItems.status).toBe(400);
    expect(fieldErrors(noItems.body).requestedItems).toBeTruthy();
    expect((await post(officer, infoUrl(B.id), { ...REQUEST, message: ' ' })).status).toBe(400);

    const past = await post(officer, infoUrl(B.id), { ...REQUEST, replyByDate: inDays(-1) });
    expect(past.status).toBe(400);
    expect(fieldErrors(past.body).replyByDate).toBeTruthy();
    const far = await post(officer, infoUrl(B.id), { ...REQUEST, replyByDate: inDays(90) });
    expect(far.status).toBe(400);
    const odd = await post(officer, infoUrl(B.id), { ...REQUEST, replyByDate: '30/12/2026' });
    expect(odd.status).toBe(400);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: B.id },
      select: { status: true },
    });
    expect(stored.status).toBe('UNDER_REVIEW');
  });

  it('moves the claim, tells the customer and records it', async () => {
    const res = await post(officer, infoUrl(B.id), { ...REQUEST, replyByDate: inDays(3) });
    expect(res.status).toBe(201);
    expect(res.body.claim.status).toBe('INFORMATION_REQUESTED');
    const requestId = res.body.claim.informationRequest.id as string;

    // The customer sees the request (and never who asked).
    const mine = await customer.agent.get(`/api/claims/${B.id}`);
    expect(mine.body.claim.status).toBe('INFORMATION_REQUESTED');
    expect(mine.body.claim.informationRequests).toHaveLength(1);
    expect(mine.body.claim.informationRequests[0]).toMatchObject({
      id: requestId,
      message: REQUEST.message,
      requestedItems: REQUEST.requestedItems,
    });
    expect(await notices(B.id, 'INFO_REQUESTED')).toBe(1);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { claimId: B.id, action: 'INFO_REQUESTED' },
    });
    expect(entry.detail ?? '').not.toContain('police report');
    expect(entry.afterValue).toEqual({ status: 'INFORMATION_REQUESTED' });

    // A second request while one is open is refused.
    const second = await post(officer, infoUrl(B.id), REQUEST);
    expect(second.status).toBe(409);
    expect(await audits(B.id, 'INFO_REQUESTED')).toBe(1);
  });

  it('works end to end: the customer replies and the officer is told', async () => {
    const open = await prisma.informationRequest.findFirstOrThrow({
      where: { claimId: B.id, status: 'OPEN' },
      select: { id: true },
    });
    const reply = await post(
      customer,
      `/api/claims/${B.id}/information-requests/${open.id}/respond`,
      { response: 'The police report and photos are attached.' },
    );
    expect(reply.status).toBe(200);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: B.id },
      select: { status: true },
    });
    expect(stored.status).toBe('UNDER_REVIEW');
    const told = await prisma.notification.count({
      where: { userId: officerId, claimId: B.id, type: 'GENERAL' },
    });
    expect(told).toBe(1);
  });

  it('can be withdrawn by the officer, which cancels the open request', async () => {
    // Claim D is under review (a supervisor moved it earlier); the supervisor asks, then withdraws.
    const asked = await post(supervisor, infoUrl(D.id), {
      message: 'Please confirm the policy number.',
      requestedItems: ['Policy number'],
    });
    expect(asked.status).toBe(201);

    const withdrawn = await post(supervisor, statusUrl(D.id), { toStatus: 'UNDER_REVIEW' });
    expect(withdrawn.status).toBe(200);

    const requests = await prisma.informationRequest.findMany({
      where: { claimId: D.id },
      select: { status: true, requestedById: true },
    });
    expect(requests).toEqual([{ status: 'CANCELLED', requestedById: supervisorId }]);

    const mine = await customer.agent.get(`/api/claims/${D.id}`);
    expect(mine.body.claim.status).toBe('UNDER_REVIEW');
    expect(mine.body.claim.informationRequests).toHaveLength(0);
    const line = (mine.body.claim.events as { message: string }[]).some((e) =>
      /no longer need/.test(e.message),
    );
    expect(line).toBe(true);
  });
});
