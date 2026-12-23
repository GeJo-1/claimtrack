/**
 * ============================================================
 * FILE: server/src/tests/staffDocuments.test.ts
 * PURPOSE: Proves the staff document viewer route and the "my activity" list.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): it uses a seeded demo document (real files exist for them) and the
 *   real API as an officer, a supervisor, a customer and an administrator. The checks: staff can open
 *   a picture or PDF on screen with safe headers and the right size, every opening is audited, a
 *   file cannot be reached through a different claim, customers and administrators are refused, and
 *   "my activity" shows only the signed-in person's own actions (never sign-ins, never anyone else's).
 *   The tests never compare absolute counts, because other test files share the same database.
 * RELATED REQUIREMENT: Section 5.3 (document viewer, my activity); Section 5.4 (audit); Section 9 (tests)
 * ============================================================
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, EMAILS, prisma, signIn, type Session } from './helpers';

const STAMP = Date.now();
const LETTERS = String(STAMP).replace(/\d/g, (d) => 'abcdefghij'.charAt(Number(d)));

let customer: Session;
let officer: Session;
let supervisor: Session;
let admin: Session;
let officerId = '';
let supervisorId = '';
let doc = { id: '', claimId: '', originalName: '', mimeType: '', sizeBytes: 0 };
let otherClaimId = '';

const fileUrl = (claimId: string, documentId: string) =>
  `/api/staff/claims/${claimId}/documents/${documentId}/file`;

const viewCount = (claimId: string) =>
  prisma.auditLog.count({ where: { claimId, action: 'DOCUMENT_DOWNLOADED' } });

type Entry = { id: number; action: string; claimId: string | null; detail: string | null };
const activityOf = (body: unknown): Entry[] => (body as { activity: Entry[] }).activity;

beforeAll(async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Efua',
    lastName: `Viewer${LETTERS}`,
    email: `staffdocs.${STAMP}@claimtrack.demo`,
    phone: '024 555 0108',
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
  const people = await prisma.user.findMany({
    where: { email: { in: [EMAILS.officer, EMAILS.supervisor] } },
    select: { id: true, email: true },
  });
  officerId = people.find((p) => p.email === EMAILS.officer)?.id ?? '';
  supervisorId = people.find((p) => p.email === EMAILS.supervisor)?.id ?? '';

  // A seeded document on a submitted claim, in a type that can be shown on screen.
  const found = await prisma.claimDocument.findFirst({
    where: {
      claim: { status: { not: 'DRAFT' } },
      mimeType: { in: ['application/pdf', 'image/jpeg', 'image/png'] },
    },
    select: { id: true, claimId: true, originalName: true, mimeType: true, sizeBytes: true },
  });
  if (!found) throw new Error('The seeded demo data has no viewable document.');
  doc = found;

  const other = await prisma.claim.findFirst({
    where: { status: { not: 'DRAFT' }, id: { not: doc.claimId } },
    select: { id: true },
  });
  if (!other) throw new Error('The seeded demo data has only one claim.');
  otherClaimId = other.id;
});

// ------------------------------------------------------------
// SECTION 1: The document viewer route
// ------------------------------------------------------------
describe('opening a document on screen', () => {
  it('shows the file inline with safe headers, the right type and the right size, and audits it', async () => {
    const before = await viewCount(doc.claimId);
    const res = await officer.agent.get(fileUrl(doc.claimId, doc.id));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(doc.mimeType);
    expect(res.headers['content-disposition']).toMatch(/^inline;/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Number(res.headers['content-length'])).toBe(doc.sizeBytes);

    expect(await viewCount(doc.claimId)).toBe(before + 1);
    const entry = await prisma.auditLog.findFirst({
      where: { claimId: doc.claimId, action: 'DOCUMENT_DOWNLOADED', actorId: officerId },
      orderBy: { id: 'desc' },
      select: { detail: true, entityId: true },
    });
    expect(entry?.entityId).toBe(doc.id);
    expect(entry?.detail ?? '').toContain(`Viewed "${doc.originalName}"`);
  });

  it('lets a supervisor open it too', async () => {
    const res = await supervisor.agent.get(fileUrl(doc.claimId, doc.id));
    expect(res.status).toBe(200);
  });

  it('refuses people who are not signed in, customers and administrators, and records nothing', async () => {
    const before = await viewCount(doc.claimId);
    expect((await request(app).get(fileUrl(doc.claimId, doc.id))).status).toBe(401);
    expect((await customer.agent.get(fileUrl(doc.claimId, doc.id))).status).toBe(403);
    expect((await admin.agent.get(fileUrl(doc.claimId, doc.id))).status).toBe(403);
    expect(await viewCount(doc.claimId)).toBe(before);
  });

  it('will not hand over a file through a different claim, or one that does not exist', async () => {
    expect((await officer.agent.get(fileUrl(otherClaimId, doc.id))).status).toBe(404);
    expect(
      (await officer.agent.get(fileUrl(doc.claimId, '00000000-0000-4000-8000-000000000000')))
        .status,
    ).toBe(404);
    expect((await officer.agent.get(fileUrl(doc.claimId, 'not-an-id'))).status).toBe(400);
  });
});

// ------------------------------------------------------------
// SECTION 2: My activity
// ------------------------------------------------------------
describe('my activity', () => {
  it('is for staff only', async () => {
    expect((await request(app).get('/api/staff/activity')).status).toBe(401);
    expect((await customer.agent.get('/api/staff/activity')).status).toBe(403);
    expect((await admin.agent.get('/api/staff/activity')).status).toBe(403);
  });

  it("lists the person's own latest action first, with a weekly summary", async () => {
    await officer.agent.get(fileUrl(doc.claimId, doc.id)); // something fresh to find
    const res = await officer.agent.get('/api/staff/activity');
    expect(res.status).toBe(200);

    const first = activityOf(res.body)[0];
    expect(first).toMatchObject({ action: 'DOCUMENT_DOWNLOADED', claimId: doc.claimId });
    expect(first?.detail ?? '').toContain('Viewed');
    expect(res.body.lastSevenDays.DOCUMENT_DOWNLOADED).toBeGreaterThanOrEqual(1);
  });

  it("shows only the signed-in person's own entries, and no sign-ins", async () => {
    for (const [session, id] of [
      [officer, officerId],
      [supervisor, supervisorId],
    ] as const) {
      const res = await session.agent.get('/api/staff/activity');
      const entries = activityOf(res.body);
      expect(entries.length).toBeGreaterThan(0);

      const rows = await prisma.auditLog.findMany({
        where: { id: { in: entries.map((entry) => entry.id) } },
        select: { actorId: true },
      });
      expect(rows.every((row) => row.actorId === id)).toBe(true);
      expect(
        entries.some((entry) => entry.action.startsWith('LOGIN') || entry.action === 'LOGOUT'),
      ).toBe(false);
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|"email"/i);
    }
  });
});
