/**
 * ============================================================
 * FILE: server/src/tests/staffApprovals.test.ts
 * PURPOSE: Proves the supervisor's approvals list: only people who may give the final answer can
 *   see it, a recommendation appears in it with its reason, and it leaves the list once answered.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): a brand new customer submits one claim, so the seeded demo claims
 *   are never disturbed. An officer takes it, moves it into assessment and recommends approval.
 *   The real API is then called as a supervisor (allowed), an officer, a customer and an
 *   administrator (all refused). After the supervisor answers, the claim must disappear from the
 *   list. The tests never compare absolute counts, because other test files share the database.
 * RELATED REQUIREMENT: Section 5.3 and 7F (supervisor confirms decisions); Section 5.2 (permissions); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, signIn, type Session } from './helpers';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };
const STAMP = Date.now();
const LETTERS = String(STAMP).replace(/\d/g, (d) => 'abcdefghij'.charAt(Number(d)));
const REASON = `Documents match the policy, ref ${STAMP}.`;

let customer: Session;
let officer: Session;
let supervisor: Session;
let admin: Session;
let claimId = '';
let reference = '';

type Approval = {
  id: string;
  recommendation: string;
  recommendationReason: string;
  waitingDays: number;
  recommendedBy: { firstName: string; lastName: string };
  claim: { id: string; reference: string | null; customer: { lastName: string } };
};
const approvalsOf = (body: unknown): Approval[] => (body as { approvals: Approval[] }).approvals;

const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);

beforeAll(async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Yaw',
    lastName: `Approve${LETTERS}`,
    email: `staffapproval.${STAMP}@claimtrack.demo`,
    phone: '024 555 0107',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  customer = { agent, csrfToken: res.body.csrfToken as string };

  [officer, supervisor, admin] = await Promise.all([
    signIn(EMAILS.officer),
    signIn(EMAILS.supervisor),
    signIn(EMAILS.admin),
  ]);

  // A submitted claim, taken by the officer, assessed, and recommended for approval.
  const created = await post(customer, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  claimId = created.body.claim.id as string;
  await put(customer, `/api/claims/${claimId}/incident`, {
    policyNumber: 'MTR-88005',
    incidentDate: yesterday,
    incidentLocation: 'Cape Coast',
  });
  await put(customer, `/api/claims/${claimId}/details`, {
    incidentDescription: 'A tree branch fell on the roof of my parked car.',
    estimatedLossGhs: 1400,
    vehicleRegistration: 'CR 9012-24',
  });
  const submitted = await post(customer, `/api/claims/${claimId}/submit`, TICKS);
  if (submitted.status !== 200)
    throw new Error(
      `Could not submit a claim (${submitted.status}): ${JSON.stringify(submitted.body)}`,
    );
  reference = submitted.body.claim.reference as string;

  expect((await post(officer, `/api/staff/claims/${claimId}/take`)).status).toBe(200);
  for (const toStatus of ['UNDER_REVIEW', 'ASSESSMENT']) {
    expect((await post(officer, `/api/staff/claims/${claimId}/status`, { toStatus })).status).toBe(
      200,
    );
  }
  const recommended = await post(officer, `/api/staff/claims/${claimId}/decisions`, {
    recommendation: 'APPROVE',
    reason: REASON,
  });
  expect(recommended.status).toBe(201);
});

describe('approvals list', () => {
  it('is for supervisors only, and refuses everyone else', async () => {
    expect((await request(app).get('/api/staff/approvals')).status).toBe(401);
    for (const who of [officer, customer, admin]) {
      const res = await who.agent.get('/api/staff/approvals');
      expect(res.status).toBe(403);
    }
  });

  it('shows a waiting recommendation with its reason, who made it and how long it has waited', async () => {
    const res = await supervisor.agent.get('/api/staff/approvals');
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(1);

    const mine = approvalsOf(res.body).find((item) => item.claim.id === claimId);
    expect(mine).toBeDefined();
    expect(mine).toMatchObject({
      recommendation: 'APPROVE',
      recommendationReason: REASON,
      waitingDays: 0,
      recommendedBy: { firstName: 'Kofi' },
      claim: { reference, customer: { lastName: `Approve${LETTERS}` } },
    });
    // No password data or contact details leak into this list.
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|"email"|"phone"/i);
  });

  it('lists the longest wait first', async () => {
    const res = await supervisor.agent.get('/api/staff/approvals');
    const waits = approvalsOf(res.body).map((item) => item.waitingDays);
    expect(waits).toEqual([...waits].sort((a, b) => b - a));
  });

  it('drops a claim from the list once the supervisor has answered', async () => {
    const answered = await post(supervisor, `/api/staff/claims/${claimId}/decisions/resolve`, {
      resolution: 'APPROVED',
      reason: 'Confirmed: the recommendation is sound.',
    });
    expect(answered.status).toBe(200);

    const res = await supervisor.agent.get('/api/staff/approvals');
    expect(approvalsOf(res.body).some((item) => item.claim.id === claimId)).toBe(false);
  });
});
