/**
 * ============================================================
 * FILE: server/src/tests/permissions.test.ts
 * PURPOSE: Tests roles and ownership: who can see which claims, against the seeded data.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): signs in as a customer, an officer, a supervisor and an
 *   administrator, and compares what each can see with what the database holds.
 * RELATED REQUIREMENT: Section 5.2 (roles, ownership); Section 9 (permission matrix tests, 403s)
 * ============================================================
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

const startedAt = new Date();
let customer: Session, officer: Session, supervisor: Session, admin: Session;
let ownIds = new Set<string>();
let ownClaimId = '';
let othersClaimId = '';
let draftId = '';
let nonDraftCount = 0;
let visibleEvents = 0;

beforeAll(async () => {
  const kojo = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.customer } });
  ownIds = new Set(
    (await prisma.claim.findMany({ where: { customerId: kojo.id }, select: { id: true } })).map(
      (c) => c.id,
    ),
  );
  ownClaimId = (
    await prisma.claim.findFirstOrThrow({
      where: { customerId: kojo.id, status: { not: 'DRAFT' } },
      select: { id: true },
    })
  ).id;
  othersClaimId = (
    await prisma.claim.findFirstOrThrow({
      where: { customerId: { not: kojo.id }, status: { not: 'DRAFT' } },
      select: { id: true },
    })
  ).id;
  draftId = (
    await prisma.claim.findFirstOrThrow({ where: { status: 'DRAFT' }, select: { id: true } })
  ).id;
  nonDraftCount = await prisma.claim.count({ where: { status: { not: 'DRAFT' } } });
  visibleEvents = await prisma.claimEvent.count({
    where: { claimId: ownClaimId, visibleToCustomer: true },
  });
  [customer, officer, supervisor, admin] = await Promise.all([
    signIn(EMAILS.customer),
    signIn(EMAILS.officer),
    signIn(EMAILS.supervisor),
    signIn(EMAILS.admin),
  ]);
});

describe('claims: who can see what', () => {
  it('refuses someone who is not signed in', async () => {
    expect((await request(app).get('/api/claims')).status).toBe(401);
  });

  it('shows a customer exactly their own claims, without internal fields', async () => {
    const res = await customer.agent.get('/api/claims');
    const claims = res.body.claims as Record<string, unknown>[];
    expect(res.status).toBe(200);
    expect(claims).toHaveLength(ownIds.size);
    expect(claims.every((c) => ownIds.has(String(c.id)))).toBe(true);
    expect(
      claims.every(
        (c) => !('priority' in c) && !('assignedOfficerId' in c) && !('customerId' in c),
      ),
    ).toBe(true);
  });

  it("answers 404 (not 403) when a customer opens someone else's claim, and audits the attempt", async () => {
    const res = await customer.agent.get(`/api/claims/${othersClaimId}`);
    expect(res.status).toBe(404);
    expect(errorCode(res.body)).toBe('NOT_FOUND');
    const logged = await prisma.auditLog.count({
      where: { action: 'PERMISSION_DENIED', claimId: othersClaimId, createdAt: { gte: startedAt } },
    });
    expect(logged).toBeGreaterThanOrEqual(1);
  });

  it('shows a customer their own claim with only the timeline entries meant for them', async () => {
    const res = await customer.agent.get(`/api/claims/${ownClaimId}`);
    expect(res.status).toBe(200);
    expect(res.body.claim.events).toHaveLength(visibleEvents);
    expect(res.body.claim).not.toHaveProperty('internalNotes');
    expect(res.body.claim).not.toHaveProperty('priority');
  });

  it('shows an officer every submitted claim and no drafts', async () => {
    const res = await officer.agent.get('/api/claims');
    const claims = res.body.claims as { status: string }[];
    expect(res.status).toBe(200);
    expect(claims).toHaveLength(nonDraftCount);
    expect(claims.every((c) => c.status !== 'DRAFT')).toBe(true);
  });

  it('lets an officer open any submitted claim and see internal fields', async () => {
    const res = await officer.agent.get(`/api/claims/${othersClaimId}`);
    expect(res.status).toBe(200);
    expect(res.body.claim).toHaveProperty('priority');
  });

  it("hides a customer's draft from staff", async () => {
    expect((await officer.agent.get(`/api/claims/${draftId}`)).status).toBe(404);
  });

  it('refuses an administrator (403) and audits it', async () => {
    const res = await admin.agent.get('/api/claims');
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('FORBIDDEN');
    const logged = await prisma.auditLog.count({
      where: { action: 'PERMISSION_DENIED', actorRole: 'ADMIN', createdAt: { gte: startedAt } },
    });
    expect(logged).toBeGreaterThanOrEqual(1);
  });

  it('lets a supervisor list claims', async () => {
    expect((await supervisor.agent.get('/api/claims')).status).toBe(200);
  });

  it('refuses a malformed claim id with 400', async () => {
    const res = await officer.agent.get('/api/claims/not-a-real-id');
    expect(res.status).toBe(400);
    expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
  });
});
