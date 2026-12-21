/**
 * ============================================================
 * FILE: server/src/tests/staffDecisions.test.ts
 * PURPOSE: Proves the decision workflow: an officer recommends with a reason, only a supervisor
 *   gives the final answer, and what the customer can and cannot see.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): a brand new customer submits four claims, so the seeded demo
 *   claims are never disturbed. The real API is then used as an officer, a supervisor, the
 *   customer and an administrator. It checks: a recommendation needs a reason and an assessed
 *   claim; the customer is told only that a supervisor will decide (never the recommendation or
 *   the reason); officers cannot give the final answer; a supervisor can confirm, override or send
 *   back, always with a reason; declining needs a plain-words reason for the customer, which the
 *   customer sees while the internal reason stays private; approving stamps the liability date;
 *   every step writes notifications and audit entries; and an answered decision cannot be
 *   answered twice. Counts are checked only for claims created in this file.
 * RELATED REQUIREMENT: Section 5.3 and 7F (decision workflow); Section 5.4 (audit); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };
const STAMP = Date.now();
const LETTERS = String(STAMP).replace(/\d/g, (d) => 'abcdefghij'.charAt(Number(d)));

let customer: Session;
let officer: Session;
let supervisor: Session;
let admin: Session;
let officerId = '';
let supervisorId = '';
let customerId = '';
// E: confirm an approval. F: override into a decline. G: send back, then recommend again.
// H: a claim that is not ready for any decision.
let E = '';
let F = '';
let G = '';
let H = '';

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

const recommendUrl = (id: string) => `/api/staff/claims/${id}/decisions`;
const resolveUrl = (id: string) => `/api/staff/claims/${id}/decisions/resolve`;
const statusUrl = (id: string) => `/api/staff/claims/${id}/status`;

async function submittedClaim(session: Session): Promise<string> {
  const created = await post(session, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  const id = created.body.claim.id as string;
  await put(session, `/api/claims/${id}/incident`, {
    policyNumber: 'MTR-88005',
    incidentDate: yesterday,
    incidentLocation: 'Cape Coast',
  });
  await put(session, `/api/claims/${id}/details`, {
    incidentDescription: 'A tree branch fell on the roof of my parked car.',
    estimatedLossGhs: 1400,
    vehicleRegistration: 'CR 9012-24',
  });
  const submitted = await post(session, `/api/claims/${id}/submit`, TICKS);
  if (submitted.status !== 200) throw new Error(`Could not submit a claim (${submitted.status}).`);
  return id;
}

/** The officer takes the claim and moves it into assessment. */
async function toAssessment(id: string): Promise<void> {
  expect((await post(officer, `/api/staff/claims/${id}/take`)).status).toBe(200);
  expect((await post(officer, statusUrl(id), { toStatus: 'UNDER_REVIEW' })).status).toBe(200);
  expect((await post(officer, statusUrl(id), { toStatus: 'ASSESSMENT' })).status).toBe(200);
}

const count = {
  customerNotices: (claimId: string, type: 'DECISION_MADE' | 'STATUS_CHANGED') =>
    prisma.notification.count({ where: { userId: customerId, claimId, type } }),
  staffNotices: (userId: string, claimId: string) =>
    prisma.notification.count({ where: { userId, claimId, type: 'GENERAL' } }),
  audits: (claimId: string, action: 'DECISION_RECOMMENDED' | 'DECISION_CONFIRMED') =>
    prisma.auditLog.count({ where: { claimId, action } }),
};

const claimRow = (id: string) =>
  prisma.claim.findUniqueOrThrow({
    where: { id },
    select: { status: true, liabilityAdmittedAt: true },
  });

beforeAll(async () => {
  const agent = request.agent(app);
  const email = `staffdecision.${STAMP}@claimtrack.demo`;
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Abena',
    lastName: `Decide${LETTERS}`,
    email,
    phone: '024 555 0106',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  customer = { agent, csrfToken: res.body.csrfToken as string };
  customerId = (await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } })).id;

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

  E = await submittedClaim(customer);
  F = await submittedClaim(customer);
  G = await submittedClaim(customer);
  H = await submittedClaim(customer);
});

// ------------------------------------------------------------
// SECTION 1: Recommending
// ------------------------------------------------------------
describe('recommending a decision', () => {
  const REASON = `All documents match the policy, ref ${STAMP}.`;

  it('is refused before assessment, without a reason, and for the wrong people', async () => {
    // H is still "Submitted".
    await post(officer, `/api/staff/claims/${H}/take`);
    const early = await post(officer, recommendUrl(H), {
      recommendation: 'APPROVE',
      reason: REASON,
    });
    expect(early.status).toBe(409);
    expect(errorCode(early.body)).toBe('INVALID_TRANSITION');

    await toAssessment(E);
    const noReason = await post(officer, recommendUrl(E), {
      recommendation: 'APPROVE',
      reason: ' ',
    });
    expect(noReason.status).toBe(400);
    expect(fieldErrors(noReason.body).reason).toBeTruthy();
    const badWord = await post(officer, recommendUrl(E), {
      recommendation: 'MAYBE',
      reason: REASON,
    });
    expect(badWord.status).toBe(400);

    expect(
      (await post(customer, recommendUrl(E), { recommendation: 'APPROVE', reason: REASON })).status,
    ).toBe(403);
    expect(
      (await post(admin, recommendUrl(E), { recommendation: 'APPROVE', reason: REASON })).status,
    ).toBe(403);

    // F has not been taken by the officer: not the handler.
    const notHandler = await post(officer, recommendUrl(F), {
      recommendation: 'APPROVE',
      reason: REASON,
    });
    expect(notHandler.status).toBe(403);
    expect((await claimRow(E)).status).toBe('ASSESSMENT');
  });

  it('sends the claim to a supervisor and tells the customer only that', async () => {
    const res = await post(officer, recommendUrl(E), { recommendation: 'APPROVE', reason: REASON });
    expect(res.status).toBe(201);
    expect(res.body.claim).toMatchObject({
      id: E,
      status: 'DECISION_PENDING',
      decision: { recommendation: 'APPROVE' },
    });

    // An open decision exists, with the reason, for staff.
    const workspace = await supervisor.agent.get(`/api/staff/claims/${E}`);
    expect(workspace.body.claim.actions).toMatchObject({ canResolveDecision: true, canWork: true });
    expect(workspace.body.claim.decisions).toHaveLength(1);
    expect(workspace.body.claim.decisions[0]).toMatchObject({
      recommendation: 'APPROVE',
      recommendationReason: REASON,
      resolution: null,
    });

    // The customer sees the status, but never the recommendation or its reason.
    const mine = await customer.agent.get(`/api/claims/${E}`);
    expect(mine.body.claim.status).toBe('DECISION_PENDING');
    const text = JSON.stringify(mine.body);
    expect(text).not.toContain(REASON);
    expect(text).not.toMatch(/APPROVE\b/);
    expect(await count.customerNotices(E, 'STATUS_CHANGED')).toBeGreaterThanOrEqual(2);

    // The supervisor is told; the audit log notes the recommendation but not the reason.
    expect(await count.staffNotices(supervisorId, E)).toBe(1);
    const entries = await prisma.auditLog.findMany({
      where: { claimId: E, action: 'DECISION_RECOMMENDED' },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.actorId).toBe(officerId);
    expect(entries[0]?.detail ?? '').not.toContain(REASON);
    expect(entries[0]?.afterValue).toMatchObject({ recommendation: 'APPROVE' });
  });

  it('allows no second recommendation, and no plain status change, while it waits', async () => {
    const again = await post(officer, recommendUrl(E), {
      recommendation: 'DECLINE',
      reason: 'Changed my mind.',
    });
    expect(again.status).toBe(409);
    expect(await count.audits(E, 'DECISION_RECOMMENDED')).toBe(1);

    for (const toStatus of ['APPROVED', 'DECLINED', 'ASSESSMENT']) {
      const res = await post(supervisor, statusUrl(E), { toStatus });
      expect(res.status, toStatus).toBe(409);
    }
  });
});

// ------------------------------------------------------------
// SECTION 2: Officers can never decide alone
// ------------------------------------------------------------
describe('the final answer', () => {
  const ANSWER = { resolution: 'APPROVED', reason: 'Agree with the officer.' };

  it('is refused for officers, customers and administrators, changing nothing', async () => {
    for (const session of [officer, customer, admin]) {
      const res = await post(session, resolveUrl(E), ANSWER);
      expect(res.status).toBe(403);
    }
    expect((await claimRow(E)).status).toBe('DECISION_PENDING');
    expect(await count.audits(E, 'DECISION_CONFIRMED')).toBe(0);
  });

  it('needs a reason, and a claim that is waiting for a decision', async () => {
    const noReason = await post(supervisor, resolveUrl(E), { resolution: 'APPROVED', reason: '' });
    expect(noReason.status).toBe(400);
    expect(fieldErrors(noReason.body).reason).toBeTruthy();
    const badWord = await post(supervisor, resolveUrl(E), { resolution: 'MAYBE', reason: 'x' });
    expect(badWord.status).toBe(400);

    // H is still "Submitted": nothing is waiting.
    const notWaiting = await post(supervisor, resolveUrl(H), ANSWER);
    expect(notWaiting.status).toBe(409);
    expect(errorCode(notWaiting.body)).toBe('INVALID_TRANSITION');
  });

  it('lets a supervisor confirm an approval, which tells everyone and stamps the liability date', async () => {
    const res = await post(supervisor, resolveUrl(E), ANSWER);
    expect(res.status).toBe(200);
    expect(res.body.claim).toEqual({ id: E, status: 'APPROVED', resolution: 'APPROVED' });

    const stored = await claimRow(E);
    expect(stored.status).toBe('APPROVED');
    expect(stored.liabilityAdmittedAt).toBeInstanceOf(Date);

    const decision = await prisma.decision.findFirstOrThrow({ where: { claimId: E } });
    expect(decision).toMatchObject({
      resolution: 'APPROVED',
      resolutionReason: ANSWER.reason,
      resolvedById: supervisorId,
      customerFacingReason: null,
    });
    expect(decision.resolvedAt).toBeInstanceOf(Date);

    // The customer is told it was approved.
    const mine = await customer.agent.get(`/api/claims/${E}`);
    const lines = (mine.body.claim.events as { type: string; message: string }[])
      .filter((e) => e.type === 'DECISION_MADE')
      .map((e) => e.message);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/approved/);
    expect(await count.customerNotices(E, 'DECISION_MADE')).toBe(1);

    // The officer who recommended is told it was confirmed.
    expect(await count.staffNotices(officerId, E)).toBe(1);

    // The audit entry says confirmed, with before and after.
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { claimId: E, action: 'DECISION_CONFIRMED' },
    });
    expect(entry.actorId).toBe(supervisorId);
    expect(entry.detail ?? '').toMatch(/confirmed/);
    expect(entry.beforeValue).toMatchObject({
      status: 'DECISION_PENDING',
      recommendation: 'APPROVE',
    });
    expect(entry.afterValue).toMatchObject({ status: 'APPROVED', resolution: 'APPROVED' });

    // It cannot be answered twice.
    const twice = await post(supervisor, resolveUrl(E), ANSWER);
    expect(twice.status).toBe(409);
    expect(await count.audits(E, 'DECISION_CONFIRMED')).toBe(1);
  });
});

// ------------------------------------------------------------
// SECTION 3: Overriding
// ------------------------------------------------------------
describe('overriding a recommendation', () => {
  const INTERNAL = `Policy lapsed on 1 Nov, see underwriting ${STAMP}.`;
  const FOR_CUSTOMER = 'Your policy had expired on the date of the accident.';

  it('needs a plain-words reason for the customer when declining', async () => {
    await toAssessment(F);
    const rec = await post(officer, recommendUrl(F), {
      recommendation: 'APPROVE',
      reason: 'Photos and report match.',
    });
    expect(rec.status).toBe(201);

    const missing = await post(supervisor, resolveUrl(F), {
      resolution: 'DECLINED',
      reason: INTERNAL,
    });
    expect(missing.status).toBe(400);
    expect(fieldErrors(missing.body).customerFacingReason).toBeTruthy();
    expect((await claimRow(F)).status).toBe('DECISION_PENDING');
  });

  it('declines against the recommendation: the customer reads one reason, never the internal one', async () => {
    const res = await post(supervisor, resolveUrl(F), {
      resolution: 'DECLINED',
      reason: INTERNAL,
      customerFacingReason: FOR_CUSTOMER,
    });
    expect(res.status).toBe(200);
    expect(res.body.claim).toMatchObject({ status: 'DECLINED', resolution: 'DECLINED' });
    expect((await claimRow(F)).liabilityAdmittedAt).toBeNull();

    const mine = await customer.agent.get(`/api/claims/${F}`);
    const text = JSON.stringify(mine.body);
    expect(text).toContain(FOR_CUSTOMER);
    expect(text).not.toContain(INTERNAL);
    expect(await count.customerNotices(F, 'DECISION_MADE')).toBe(1);

    // The audit log and the officer's notice both say it was an override.
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { claimId: F, action: 'DECISION_CONFIRMED' },
    });
    expect(entry.detail ?? '').toMatch(/overrode/);
    expect(entry.detail ?? '').not.toContain(INTERNAL);
    const notice = await prisma.notification.findFirstOrThrow({
      where: { userId: officerId, claimId: F, type: 'GENERAL' },
    });
    expect(notice.body).toMatch(/overrode/);

    // A declined claim is finished: nothing more can be done to its status.
    const more = await post(officer, statusUrl(F), { toStatus: 'UNDER_REVIEW' });
    expect(more.status).toBe(409);
  });
});

// ------------------------------------------------------------
// SECTION 4: Sending back
// ------------------------------------------------------------
describe('sending a claim back', () => {
  it('returns it to assessment, keeps the history, and allows a fresh recommendation', async () => {
    await toAssessment(G);
    const first = await post(officer, recommendUrl(G), {
      recommendation: 'DECLINE',
      reason: 'Looks suspicious.',
    });
    expect(first.status).toBe(201);

    const back = await post(supervisor, resolveUrl(G), {
      resolution: 'SENT_BACK',
      reason: 'Please get the garage estimate first.',
    });
    expect(back.status).toBe(200);
    expect(back.body.claim).toMatchObject({ status: 'ASSESSMENT', resolution: 'SENT_BACK' });

    const mine = await customer.agent.get(`/api/claims/${G}`);
    expect(mine.body.claim.status).toBe('ASSESSMENT');
    expect(JSON.stringify(mine.body)).not.toContain('garage estimate');
    expect(await count.customerNotices(G, 'DECISION_MADE')).toBe(0);

    // The first recommendation stays in the history, marked "sent back".
    const decisions = await prisma.decision.findMany({ where: { claimId: G } });
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({ recommendation: 'DECLINE', resolution: 'SENT_BACK' });

    // The officer can now make a new recommendation, giving a second decision record.
    const second = await post(officer, recommendUrl(G), {
      recommendation: 'APPROVE',
      reason: 'Estimate received and fair.',
    });
    expect(second.status).toBe(201);
    expect(await prisma.decision.count({ where: { claimId: G } })).toBe(2);
    expect(await count.audits(G, 'DECISION_RECOMMENDED')).toBe(2);
  });
});
