/**
 * ============================================================
 * FILE: server/src/tests/staff.test.ts
 * PURPOSE: Proves the staff API: who may use it, that the queue filters, sorts, pages and searches
 *   correctly, what the claim workspace returns, and that taking or assigning a claim is safe.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): a brand new customer submits two claims (and keeps one draft), so
 *   the test never disturbs the seeded demo claims. Officers, a supervisor, a customer and an
 *   administrator then call the real API. The checks cover: refusals by role, drafts staying
 *   invisible (and the attempt being audited), filters returning only matching claims, stable
 *   paging, search by reference and by name, the shape of the workspace data (no password data,
 *   newest audit entry first, audit history only for roles allowed to read it), taking a claim
 *   (once only), and a supervisor assigning (only active officers, only open claims, one notice).
 *   The tests never compare absolute counts, because other test files share the same database.
 * RELATED REQUIREMENT: Section 5.3 (staff queue and workspace); Section 5.2 (permissions); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME, OPEN_STATUSES } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };
const STAMP = Date.now();
// Unique and letters-only (names may not contain digits), so a name search finds only this test's customer.
const LAST_NAME = `Queue${String(STAMP).replace(/\d/g, (d) => 'abcdefghij'.charAt(Number(d)))}`;

let customer: Session;
let officer: Session;
let supervisor: Session;
let admin: Session;
let officerId = '';
let supervisorId = '';
let customerId = '';
let claimA = { id: '', reference: '' }; // used for "take"
let claimB = { id: '', reference: '' }; // used for "assign"
let draftId = '';

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

type QueueRow = {
  id: string;
  reference: string | null;
  status: string;
  priority: string;
  assignedOfficer: { id: string } | null;
  ageDays: number | null;
};
const rowsOf = (body: unknown): QueueRow[] => (body as { claims: QueueRow[] }).claims;

/** Starts a motor claim with every answer filled in (not yet submitted). */
async function draftClaim(session: Session): Promise<string> {
  const created = await post(session, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  const id = created.body.claim.id as string;
  await put(session, `/api/claims/${id}/incident`, {
    policyNumber: 'MTR-88003',
    incidentDate: yesterday,
    incidentLocation: 'Tamale',
  });
  await put(session, `/api/claims/${id}/details`, {
    incidentDescription: 'A delivery van scraped the side of my car in a car park.',
    estimatedLossGhs: 1800,
    vehicleRegistration: 'NR 1234-24',
  });
  return id;
}

async function submittedClaim(session: Session) {
  const id = await draftClaim(session);
  const submitted = await post(session, `/api/claims/${id}/submit`, TICKS);
  if (submitted.status !== 200) throw new Error(`Could not submit a claim (${submitted.status}).`);
  return { id, reference: submitted.body.claim.reference as string };
}

beforeAll(async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Esi',
    lastName: LAST_NAME,
    email: `staffqueue.${STAMP}@claimtrack.demo`,
    phone: '024 555 0104',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  customer = { agent, csrfToken: res.body.csrfToken as string };
  customerId = (res.body.user?.id ?? '') as string;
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
  if (!customerId) {
    customerId = (
      await prisma.user.findFirstOrThrow({
        where: { lastName: LAST_NAME },
        select: { id: true },
      })
    ).id;
  }

  claimA = await submittedClaim(customer);
  claimB = await submittedClaim(customer);
  draftId = await draftClaim(customer); // never submitted: staff must not see it
});

// ------------------------------------------------------------
// SECTION 1: Who may use the staff API
// ------------------------------------------------------------
describe('access', () => {
  it('refuses anyone who is not signed in', async () => {
    const res = await request(app).get('/api/staff/claims');
    expect(res.status).toBe(401);
  });

  it('refuses customers and administrators on every staff route', async () => {
    for (const session of [customer, admin]) {
      for (const url of [
        '/api/staff/claims',
        '/api/staff/officers',
        `/api/staff/claims/${claimA.id}`,
      ]) {
        const res = await session.agent.get(url);
        expect(res.status, url).toBe(403);
      }
      const take = await post(session, `/api/staff/claims/${claimA.id}/take`);
      expect(take.status).toBe(403);
    }
  });
});

// ------------------------------------------------------------
// SECTION 2: The queue
// ------------------------------------------------------------
describe('queue', () => {
  it('lists submitted claims with the fields the screen needs, never drafts', async () => {
    const res = await officer.agent.get('/api/staff/claims?pageSize=100');
    expect(res.status).toBe(200);
    const rows = rowsOf(res.body);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.status !== 'DRAFT')).toBe(true);
    expect(rows.some((row) => row.id === draftId)).toBe(false);
    expect(rows.some((row) => row.id === claimA.id)).toBe(true);
    expect(res.body.totals).toMatchObject({
      all: expect.any(Number),
      unassigned: expect.any(Number),
      mine: expect.any(Number),
      byStatus: expect.any(Object),
    });
    // The age in whole days is worked out by the server; a claim submitted a moment ago is 0.
    expect(rows.find((row) => row.id === claimA.id)?.ageDays).toBe(0);
    expect(rows[0]).toMatchObject({
      claimType: { code: expect.any(String), name: expect.any(String) },
      customer: { firstName: expect.any(String), lastName: expect.any(String) },
    });
  });

  it('filters by status, assignee, priority, type and scope', async () => {
    const byStatus = await officer.agent.get('/api/staff/claims?status=SUBMITTED&pageSize=100');
    expect(rowsOf(byStatus.body).every((row) => row.status === 'SUBMITTED')).toBe(true);
    expect(rowsOf(byStatus.body).some((row) => row.id === claimA.id)).toBe(true);

    const unassigned = await officer.agent.get(
      '/api/staff/claims?assignee=unassigned&pageSize=100',
    );
    expect(rowsOf(unassigned.body).every((row) => row.assignedOfficer === null)).toBe(true);

    const mine = await officer.agent.get('/api/staff/claims?assignee=me&pageSize=100');
    expect(rowsOf(mine.body).every((row) => row.assignedOfficer?.id === officerId)).toBe(true);

    const normal = await officer.agent.get('/api/staff/claims?priority=NORMAL&pageSize=100');
    expect(rowsOf(normal.body).every((row) => row.priority === 'NORMAL')).toBe(true);

    const motor = await officer.agent.get('/api/staff/claims?type=MOTOR_OWN_DAMAGE&pageSize=100');
    expect(rowsOf(motor.body).some((row) => row.id === claimA.id)).toBe(true);
    const nothing = await officer.agent.get('/api/staff/claims?type=NO_SUCH_TYPE');
    expect(rowsOf(nothing.body)).toHaveLength(0);

    const open = await officer.agent.get('/api/staff/claims?scope=open&pageSize=100');
    const openList: readonly string[] = OPEN_STATUSES;
    expect(rowsOf(open.body).every((row) => openList.includes(row.status))).toBe(true);
    const finished = await officer.agent.get('/api/staff/claims?scope=finished&pageSize=100');
    expect(rowsOf(finished.body).every((row) => !openList.includes(row.status))).toBe(true);
  });

  it('filters by age group using the submission date', async () => {
    const fresh = await officer.agent.get('/api/staff/claims?age=0-3&pageSize=100');
    expect(rowsOf(fresh.body).some((row) => row.id === claimA.id)).toBe(true);
    const old = await officer.agent.get('/api/staff/claims?age=15plus&pageSize=100');
    expect(rowsOf(old.body).some((row) => row.id === claimA.id)).toBe(false);
  });

  it('searches by reference and by customer name', async () => {
    const byReference = await officer.agent.get(
      `/api/staff/claims?q=${encodeURIComponent(claimA.reference.toLowerCase())}`,
    );
    expect(rowsOf(byReference.body).map((row) => row.id)).toEqual([claimA.id]);

    const byName = await officer.agent.get(`/api/staff/claims?q=${encodeURIComponent(LAST_NAME)}`);
    const ids = rowsOf(byName.body).map((row) => row.id);
    expect(ids).toContain(claimA.id);
    expect(ids).toContain(claimB.id);
    expect(ids).not.toContain(draftId);

    // Two words: both must match (first name AND last name).
    const twoWords = await officer.agent.get(
      `/api/staff/claims?q=${encodeURIComponent(`esi ${LAST_NAME}`)}`,
    );
    expect(rowsOf(twoWords.body).map((row) => row.id)).toContain(claimA.id);
    const wrongWord = await officer.agent.get(
      `/api/staff/claims?q=${encodeURIComponent(`zzzzzz ${LAST_NAME}`)}`,
    );
    expect(rowsOf(wrongWord.body)).toHaveLength(0);
  });

  it('pages without repeating or skipping claims, in a stable order', async () => {
    const first = await officer.agent.get(
      '/api/staff/claims?sort=reference&order=asc&pageSize=2&page=1',
    );
    const second = await officer.agent.get(
      '/api/staff/claims?sort=reference&order=asc&pageSize=2&page=2',
    );
    expect(first.status).toBe(200);
    expect(first.body.total).toBeGreaterThanOrEqual(3);
    const a = rowsOf(first.body);
    const b = rowsOf(second.body);
    expect(a).toHaveLength(2);
    expect(b.length).toBeGreaterThan(0);
    expect(a.some((row) => b.some((other) => other.id === row.id))).toBe(false);

    const references = [...a, ...b].map((row) => row.reference ?? '');
    expect(references).toEqual([...references].sort());
  });

  it('refuses sort words, page sizes and statuses that are not allowed', async () => {
    for (const url of [
      '/api/staff/claims?sort=passwordHash',
      '/api/staff/claims?pageSize=101',
      '/api/staff/claims?status=DONE',
      '/api/staff/claims?page=0',
    ]) {
      const res = await officer.agent.get(url);
      expect(res.status, url).toBe(400);
      expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
    }
  });
});

// ------------------------------------------------------------
// SECTION 3: The claim workspace
// ------------------------------------------------------------
describe('workspace', () => {
  it('returns everything about one claim, with no password data', async () => {
    const res = await supervisor.agent.get(`/api/staff/claims/${claimA.id}`);
    expect(res.status).toBe(200);
    const claim = res.body.claim;
    expect(claim).toMatchObject({
      id: claimA.id,
      reference: claimA.reference,
      status: 'SUBMITTED',
      customer: { id: customerId, lastName: LAST_NAME },
      claimType: { code: 'MOTOR_OWN_DAMAGE' },
      checklist: {
        items: expect.any(Array),
        completeness: {
          required: expect.any(Number),
          received: expect.any(Number),
          percent: expect.any(Number),
        },
      },
    });
    expect(claim.claimType.requiredDocuments).toBeUndefined();
    // A supervisor may work on any claim; the only plain next step from "Submitted" is review.
    expect(claim.actions).toMatchObject({
      canWork: true,
      canTake: true,
      nextStatuses: ['UNDER_REVIEW'],
    });
    expect(Array.isArray(claim.events)).toBe(true);
    expect(Array.isArray(claim.documents)).toBe(true);
    expect(Array.isArray(claim.internalNotes)).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/i);
  });

  it('shows audit history to a supervisor, newest first, and not to an officer', async () => {
    const asSupervisor = await supervisor.agent.get(`/api/staff/claims/${claimA.id}`);
    expect(asSupervisor.body.claim.canViewAudit).toBe(true);
    const ids = (asSupervisor.body.claim.auditHistory as { id: number }[]).map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0); // the submission was audited
    expect(ids).toEqual([...ids].sort((x, y) => y - x));

    const asOfficer = await officer.agent.get(`/api/staff/claims/${claimA.id}`);
    expect(asOfficer.status).toBe(200);
    expect(asOfficer.body.claim.canViewAudit).toBe(false);
    expect(asOfficer.body.claim.auditHistory).toEqual([]);
    expect(asOfficer.body.claim.actions).toMatchObject({ canWork: false, nextStatuses: [] });
  });

  it('treats a draft as not found and records the attempt', async () => {
    const res = await officer.agent.get(`/api/staff/claims/${draftId}`);
    expect(res.status).toBe(404);
    const take = await post(officer, `/api/staff/claims/${draftId}/take`);
    expect(take.status).toBe(404);
    const denied = await prisma.auditLog.count({
      where: { claimId: draftId, action: 'PERMISSION_DENIED', actorId: officerId },
    });
    expect(denied).toBeGreaterThanOrEqual(2);
  });

  it('answers not found for a claim that does not exist or an id that is not valid', async () => {
    const missing = await officer.agent.get(
      '/api/staff/claims/3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10',
    );
    expect(missing.status).toBe(404);
    const bad = await officer.agent.get('/api/staff/claims/not-an-id');
    expect(bad.status).toBe(400);
  });
});

// ------------------------------------------------------------
// SECTION 4: Officers
// ------------------------------------------------------------
describe('officers list', () => {
  it('lists active officers and supervisors with their open workload', async () => {
    const res = await officer.agent.get('/api/staff/officers');
    expect(res.status).toBe(200);
    const list = res.body.officers as { id: string; role: string; openClaims: number }[];
    expect(list.some((person) => person.id === officerId)).toBe(true);
    expect(list.every((person) => ['CLAIMS_OFFICER', 'SUPERVISOR'].includes(person.role))).toBe(
      true,
    );
    expect(list.every((person) => Number.isInteger(person.openClaims))).toBe(true);
    expect(list.some((person) => person.id === customerId)).toBe(false);
  });
});

// ------------------------------------------------------------
// SECTION 5: Taking a claim
// ------------------------------------------------------------
describe('take', () => {
  it('lets an officer take an unassigned claim once, privately and with an audit entry', async () => {
    const res = await post(officer, `/api/staff/claims/${claimA.id}/take`);
    expect(res.status).toBe(200);
    expect(res.body.claim.assignedOfficer.id).toBe(officerId);

    const stored = await prisma.claim.findUniqueOrThrow({
      where: { id: claimA.id },
      select: { assignedOfficerId: true, status: true },
    });
    expect(stored).toEqual({ assignedOfficerId: officerId, status: 'SUBMITTED' });

    const event = await prisma.claimEvent.findFirst({
      where: { claimId: claimA.id, type: 'ASSIGNED' },
    });
    expect(event?.visibleToCustomer).toBe(false);

    const audits = await prisma.auditLog.findMany({
      where: { claimId: claimA.id, action: 'CLAIM_ASSIGNED' },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.actorId).toBe(officerId);
    expect(audits[0]?.afterValue).toMatchObject({ assignedOfficer: expect.any(String) });

    // The customer's own timeline never shows who handles the claim.
    const mine = await customer.agent.get(`/api/claims/${claimA.id}`);
    const types = (mine.body.claim.events as { type: string }[]).map((e) => e.type);
    expect(types).not.toContain('ASSIGNED');
  });

  it('refuses a second take, from the same officer or anyone else', async () => {
    const again = await post(officer, `/api/staff/claims/${claimA.id}/take`);
    expect(again.status).toBe(409);
    expect(errorCode(again.body)).toBe('CONFLICT');
    const other = await post(supervisor, `/api/staff/claims/${claimA.id}/take`);
    expect(other.status).toBe(409);
    const audits = await prisma.auditLog.count({
      where: { claimId: claimA.id, action: 'CLAIM_ASSIGNED' },
    });
    expect(audits).toBe(1);
  });
});

// ------------------------------------------------------------
// SECTION 6: Assigning a claim
// ------------------------------------------------------------
describe('assign', () => {
  it('is for supervisors only', async () => {
    const res = await post(officer, `/api/staff/claims/${claimB.id}/assign`, { officerId });
    expect(res.status).toBe(403);
  });

  it('lets a supervisor assign an officer, who is notified once', async () => {
    const res = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, { officerId });
    expect(res.status).toBe(200);
    expect(res.body.claim.assignedOfficer.id).toBe(officerId);

    const notices = await prisma.notification.count({
      where: { userId: officerId, claimId: claimB.id, type: 'ASSIGNED' },
    });
    expect(notices).toBe(1);
    const audits = await prisma.auditLog.count({
      where: { claimId: claimB.id, action: 'CLAIM_ASSIGNED', actorId: supervisorId },
    });
    expect(audits).toBe(1);
  });

  it('refuses the same officer again, and people who are not officers', async () => {
    const same = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, { officerId });
    expect(same.status).toBe(409);

    const customerTarget = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, {
      officerId: customerId,
    });
    expect(customerTarget.status).toBe(400);
    expect(fieldErrors(customerTarget.body).officerId).toBeTruthy();

    const unknown = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, {
      officerId: '3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10',
    });
    expect(unknown.status).toBe(400);

    const notAnId = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, {
      officerId: 'kofi',
    });
    expect(notAnId.status).toBe(400);
  });

  it('can move a claim to another person, with no notice when the supervisor takes it themself', async () => {
    const res = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, {
      officerId: supervisorId,
    });
    expect(res.status).toBe(200);
    const notices = await prisma.notification.count({
      where: { userId: supervisorId, claimId: claimB.id, type: 'ASSIGNED' },
    });
    expect(notices).toBe(0);
  });

  it('refuses a claim that is already finished', async () => {
    await prisma.claim.update({ where: { id: claimB.id }, data: { status: 'CLOSED' } });
    const res = await post(supervisor, `/api/staff/claims/${claimB.id}/assign`, { officerId });
    expect(res.status).toBe(409);
    const take = await post(officer, `/api/staff/claims/${claimB.id}/take`);
    expect(take.status).toBe(409);
  });
});
