/**
 * ============================================================
 * FILE: server/src/tests/claimWizard.test.ts
 * PURPOSE: Tests the whole customer journey: start a claim, fill in the steps, submit it.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): registers a brand new customer, walks a motor claim through the wizard
 *   (including every refusal along the way), submits it, and checks the database for the reference
 *   number, timeline, notification, simulated email and audit entry. A second customer then tries
 *   to touch it and is turned away.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard, submission); Section 5.2 (ownership); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME, CLAIM_REFERENCE_PATTERN } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

const startedAt = new Date();
const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

const INCIDENT = {
  policyNumber: 'MTR-12345',
  incidentDate: yesterday,
  incidentLocation: 'Madina, Accra',
};
const DETAILS = {
  incidentDescription:
    'Another vehicle reversed into the front left of my car and damaged the bumper.',
  estimatedLossGhs: 4500,
  vehicleRegistration: 'gr 4821 24',
};
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };

let customer: Session;
let other: Session;
let officer: Session;
let draftId = '';
let reference = '';

const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

beforeAll(async () => {
  // A brand new customer, so this test never disturbs the seeded demo customers.
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Esi',
    lastName: 'Quaye',
    email: `wizard.${Date.now()}@claimtrack.demo`,
    phone: '024 555 0101',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  customer = { agent, csrfToken: res.body.csrfToken as string };
  [other, officer] = await Promise.all([signIn(EMAILS.customer), signIn(EMAILS.officer)]);
});

describe('claim types', () => {
  it('are public and come with their document checklists', async () => {
    const res = await request(app).get('/api/claim-types');
    const types = res.body.claimTypes as { requiredDocuments: unknown[] }[];
    expect(res.status).toBe(200);
    expect(types).toHaveLength(7);
    expect(types.every((t) => t.requiredDocuments.length > 0)).toBe(true);
  });
});

describe('starting a claim', () => {
  it('needs a signed-in customer', async () => {
    expect(
      (await request(app).post('/api/claims').send({ claimType: 'MOTOR_OWN_DAMAGE' })).status,
    ).toBe(401);
    expect((await post(officer, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' })).status).toBe(
      403,
    );
  });

  it('refuses an unknown type', async () => {
    expect((await post(customer, '/api/claims', { claimType: 'SPACESHIP' })).status).toBe(400);
  });

  it('creates a draft with no reference number, a timeline entry and an audit entry', async () => {
    const res = await post(customer, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
    expect(res.status).toBe(201);
    expect(res.body.claim.status).toBe('DRAFT');
    expect(res.body.claim.wizardStep).toBe(1);
    draftId = res.body.claim.id as string;

    const saved = await prisma.claim.findUniqueOrThrow({ where: { id: draftId } });
    expect(saved.reference).toBeNull();
    expect(await prisma.claimEvent.count({ where: { claimId: draftId, type: 'CREATED' } })).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'CLAIM_CREATED', claimId: draftId } }),
    ).toBe(1);
  });
});

describe('filling in the wizard', () => {
  it('will not save "what happened" before "when and where"', async () => {
    expect((await put(customer, `/api/claims/${draftId}/details`, DETAILS)).status).toBe(409);
  });

  it('refuses a future incident date, naming that field', async () => {
    const res = await put(customer, `/api/claims/${draftId}/incident`, {
      ...INCIDENT,
      incidentDate: tomorrow,
    });
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).incidentDate).toBeTruthy();
  });

  it('saves "when and where" and moves the draft to step 2', async () => {
    const res = await put(customer, `/api/claims/${draftId}/incident`, INCIDENT);
    expect(res.status).toBe(200);
    expect(res.body.claim.wizardStep).toBe(2);
    expect((await prisma.claim.findUniqueOrThrow({ where: { id: draftId } })).policyNumber).toBe(
      'MTR-12345',
    );
  });

  it('requires a vehicle registration for a motor claim', async () => {
    const res = await put(customer, `/api/claims/${draftId}/details`, {
      ...DETAILS,
      vehicleRegistration: undefined,
    });
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).vehicleRegistration).toBeTruthy();
  });

  it('saves the details with the plate in standard form and the loss as money', async () => {
    const res = await put(customer, `/api/claims/${draftId}/details`, DETAILS);
    expect(res.status).toBe(200);
    expect(res.body.claim.wizardStep).toBe(3);
    const saved = await prisma.claim.findUniqueOrThrow({ where: { id: draftId } });
    expect(saved.vehicleRegistration).toBe('GR 4821-24');
    expect(Number(saved.estimatedLossGhs)).toBe(4500);
  });
});

describe('submitting', () => {
  it('needs both tick-boxes', async () => {
    const res = await post(customer, `/api/claims/${draftId}/submit`, {
      ...TICKS,
      confirmTruthful: false,
    });
    expect(res.status).toBe(400);
  });

  it('lists what is missing from an incomplete draft', async () => {
    const created = await post(customer, '/api/claims', { claimType: 'FIRE_PROPERTY' });
    const res = await post(customer, `/api/claims/${created.body.claim.id}/submit`, TICKS);
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).policyNumber).toBeTruthy();
    expect(fieldErrors(res.body).incidentDescription).toBeTruthy();
  });

  it('submits a complete claim and records everything', async () => {
    const res = await post(customer, `/api/claims/${draftId}/submit`, TICKS);
    expect(res.status).toBe(200);
    reference = res.body.claim.reference as string;
    expect(reference).toMatch(CLAIM_REFERENCE_PATTERN);
    expect(res.body.claim.status).toBe('SUBMITTED');

    const saved = await prisma.claim.findUniqueOrThrow({ where: { id: draftId } });
    expect(saved.status).toBe('SUBMITTED');
    expect(saved.reference).toBe(reference);
    expect(saved.submittedAt).not.toBeNull();
    expect(saved.consentAcceptedAt).not.toBeNull();

    const events = await prisma.claimEvent.findMany({
      where: { claimId: draftId },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((e) => e.type)).toEqual(['CREATED', 'SUBMITTED']);
    expect(events.every((e) => e.visibleToCustomer)).toBe(true);
    expect(await prisma.notification.count({ where: { claimId: draftId } })).toBe(1);
    expect(
      (await prisma.outboxMessage.findFirstOrThrow({ where: { claimId: draftId } })).body,
    ).toContain('[SIMULATED');
    expect(
      await prisma.auditLog.count({
        where: { action: 'CLAIM_SUBMITTED', claimId: draftId, claimReference: reference },
      }),
    ).toBe(1);
  });

  it('takes the reference number from the year counter, in order', async () => {
    const year = Number(reference.slice(4, 8));
    const counter = await prisma.referenceCounter.findUniqueOrThrow({ where: { year } });
    expect(counter.lastNumber).toBe(Number(reference.slice(-6)));
  });

  it('refuses a second submission and any later edits', async () => {
    expect((await post(customer, `/api/claims/${draftId}/submit`, TICKS)).status).toBe(409);
    expect((await put(customer, `/api/claims/${draftId}/incident`, INCIDENT)).status).toBe(409);
  });
});

describe('other people', () => {
  it("cannot read, edit or submit someone else's claim, and the attempt is audited", async () => {
    const edit = await put(other, `/api/claims/${draftId}/incident`, INCIDENT);
    const submit = await post(other, `/api/claims/${draftId}/submit`, TICKS);
    const read = await other.agent.get(`/api/claims/${draftId}`);
    expect([edit.status, submit.status, read.status]).toEqual([404, 404, 404]);
    expect(errorCode(edit.body)).toBe('NOT_FOUND');
    const logged = await prisma.auditLog.count({
      where: { action: 'PERMISSION_DENIED', claimId: draftId, createdAt: { gte: startedAt } },
    });
    expect(logged).toBeGreaterThanOrEqual(2);
  });
});

describe('what the customer sees afterwards', () => {
  it('shows the submitted claim in their list and in detail, with only customer-visible timeline entries', async () => {
    const list = await customer.agent.get('/api/claims');
    const mine = (
      list.body.claims as { id: string; reference: string | null; status: string }[]
    ).find((c) => c.id === draftId);
    expect(mine?.reference).toBe(reference);
    expect(mine?.status).toBe('SUBMITTED');

    const detail = await customer.agent.get(`/api/claims/${draftId}`);
    expect(detail.status).toBe(200);
    expect(Number(detail.body.claim.estimatedLossGhs)).toBe(4500);
    expect(detail.body.claim.events).toHaveLength(2);
    expect(detail.body.claim.claimType.code).toBe('MOTOR_OWN_DAMAGE');
  });
});
