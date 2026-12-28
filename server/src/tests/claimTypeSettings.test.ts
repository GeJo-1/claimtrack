/**
 * ============================================================
 * FILE: server/src/tests/claimTypeSettings.test.ts
 * PURPOSE: Proves the administrator's claim type settings are safe: only administrators can use them, every
 *   change is recorded, names stay unique, a checklist item with uploaded files cannot be removed, and a
 *   checklist cannot grow without limit.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): signs in as the demo administrator and calls the real addresses. All changes
 *   are made to claim types that THIS file creates (and deletes again at the end), never to the seeded ones,
 *   because other test files run at the same time and read the seeded types. The one customer and claim
 *   needed to prove "files block removal" are made here too and cleaned up afterwards. A session for the
 *   other roles is created directly in the database, so the test needs only one real sign-in.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist); Section 5.4 (audit); Section 5.2 (roles)
 * ============================================================
 */

import {
  CLAIM_TYPE_CODES,
  CSRF_HEADER_NAME,
  MAX_CHECKLIST_ITEMS,
  type ClaimTypeSettingsRow,
} from '@claimtrack/shared';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../auth/sessions';
import { hashPassword } from '../security/password';
import {
  app,
  DEMO_PASSWORD,
  EMAILS,
  errorCode,
  errorMessage,
  prisma,
  signIn,
  type Session,
} from './helpers';

// ------------------------------------------------------------
// SECTION 1: Helpers
// ------------------------------------------------------------
const STAMP = Date.now();
const BASE = '/api/claim-type-settings';
const MY_TYPE = `TEST_CT_${STAMP}_A`;
const FULL_TYPE = `TEST_CT_${STAMP}_B`;

let admin: Session;
let typeId = '';
let fullTypeId = '';
let customerId = '';
let seededTypeId = '';
let seededItemId = '';

const post = (url: string, body: unknown = {}) =>
  admin.agent
    .post(url)
    .set(CSRF_HEADER_NAME, admin.csrfToken)
    .send(body as object);
const put = (url: string, body: unknown) =>
  admin.agent
    .put(url)
    .set(CSRF_HEADER_NAME, admin.csrfToken)
    .send(body as object);
const del = (url: string) => admin.agent.delete(url).set(CSRF_HEADER_NAME, admin.csrfToken);

const mine = async (): Promise<ClaimTypeSettingsRow> => {
  const res = await admin.agent.get(BASE);
  const found = (res.body.claimTypes as ClaimTypeSettingsRow[]).find((row) => row.id === typeId);
  if (!found) throw new Error('The test claim type is missing from the list.');
  return found;
};

const auditEntries = (entityId: string) =>
  prisma.auditLog.findMany({
    where: { action: 'SETTINGS_CHANGED', entityId },
    orderBy: { id: 'asc' },
  });

/** A session for a demo account, made directly so no real sign-in (and no rate limit) is used. */
async function cookieFor(email: string): Promise<{ cookie: string; csrfToken: string }> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const session = await createSession(prisma, user.id);
  return { cookie: `ct_session=${session.token}`, csrfToken: session.csrfToken };
}

beforeAll(async () => {
  admin = await signIn(EMAILS.admin);

  // Test types start switched OFF, so customers and other tests never see them.
  const type = await prisma.claimType.create({
    data: {
      code: MY_TYPE,
      name: `Test type ${STAMP}`,
      description: 'Made by a test.',
      icon: 'document',
      isActive: false,
      sortOrder: 9000,
    },
  });
  typeId = type.id;
  const full = await prisma.claimType.create({
    data: {
      code: FULL_TYPE,
      name: `Full test type ${STAMP}`,
      icon: 'document',
      isActive: false,
      sortOrder: 9001,
    },
  });
  fullTypeId = full.id;

  const seeded = await prisma.claimType.findFirstOrThrow({
    where: { code: 'FIRE_PROPERTY', requiredDocuments: { some: {} } },
    select: { id: true, requiredDocuments: { select: { id: true }, take: 1 } },
  });
  seededTypeId = seeded.id;
  seededItemId = seeded.requiredDocuments[0]?.id ?? '';

  const customer = await prisma.user.create({
    data: {
      email: `ct.customer.${STAMP}@claimtrack.demo`,
      passwordHash: await hashPassword(DEMO_PASSWORD),
      role: 'CUSTOMER',
      firstName: 'Checklist',
      lastName: 'Tester',
    },
  });
  customerId = customer.id;
});

afterAll(async () => {
  const claims = await prisma.claim.findMany({ where: { customerId }, select: { id: true } });
  await prisma.claimDocument.deleteMany({ where: { claimId: { in: claims.map((c) => c.id) } } });
  await prisma.claim.deleteMany({ where: { customerId } });
  await prisma.user.deleteMany({ where: { id: customerId } });
  // The checklist items of these types are removed with them.
  await prisma.claimType.deleteMany({ where: { code: { in: [MY_TYPE, FULL_TYPE] } } });
});

// ------------------------------------------------------------
// SECTION 2: Who may use it
// ------------------------------------------------------------
describe('only administrators can change claim types', () => {
  it('refuses a stranger', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
  });

  it.each([
    { role: 'CUSTOMER', email: EMAILS.customer },
    { role: 'CLAIMS_OFFICER', email: EMAILS.officer },
    { role: 'SUPERVISOR', email: EMAILS.supervisor },
  ])('refuses a $role for reading and for changing', async ({ email }) => {
    const person = await cookieFor(email);
    expect((await request(app).get(BASE).set('Cookie', person.cookie)).status).toBe(403);

    const change = await request(app)
      .put(`${BASE}/${typeId}`)
      .set('Cookie', person.cookie)
      .set(CSRF_HEADER_NAME, person.csrfToken)
      .send({ name: 'Hijacked', description: null });
    expect(change.status).toBe(403);
    expect(errorCode(change.body)).toBe('FORBIDDEN');
    expect((await prisma.claimType.findUniqueOrThrow({ where: { id: typeId } })).name).toBe(
      `Test type ${STAMP}`,
    );
  });

  it('refuses a forged request that has no CSRF token', async () => {
    const res = await admin.agent.post(`${BASE}/${typeId}/documents`).send({});
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });
});

// ------------------------------------------------------------
// SECTION 3: The list
// ------------------------------------------------------------
describe('the list', () => {
  it('shows every seeded type with its checklist and how many files use each item', async () => {
    const res = await admin.agent.get(BASE);
    expect(res.status).toBe(200);
    const rows = res.body.claimTypes as ClaimTypeSettingsRow[];

    for (const code of CLAIM_TYPE_CODES) expect(rows.map((row) => row.code)).toContain(code);
    for (const row of rows) {
      expect(Array.isArray(row.checklist)).toBe(true);
      expect(typeof row.claimCount).toBe('number');
      for (const item of row.checklist) expect(typeof item.fileCount).toBe('number');
    }
    expect(rows.find((row) => row.id === typeId)?.isActive).toBe(false);
  });

  it('keeps a switched-off type out of the public list customers use', async () => {
    const res = await request(app).get('/api/claim-types');
    expect(res.status).toBe(200);
    const codes = (res.body.claimTypes as { code: string }[]).map((type) => type.code);
    expect(codes).not.toContain(MY_TYPE);
  });
});

// ------------------------------------------------------------
// SECTION 4: The words of a type
// ------------------------------------------------------------
describe('editing a claim type', () => {
  it('changes the name and description, keeps the code, and records before and after', async () => {
    const res = await put(`${BASE}/${typeId}`, {
      name: `  Renamed test type ${STAMP} `,
      description: '',
    });
    expect(res.status).toBe(200);
    expect(res.body.claimType.name).toBe(`Renamed test type ${STAMP}`);
    expect(res.body.claimType.description).toBeNull();
    expect(res.body.claimType.code).toBe(MY_TYPE);

    const entries = await auditEntries(typeId);
    const last = entries.at(-1);
    expect(last?.entityType).toBe('ClaimType');
    expect(JSON.stringify(last?.beforeValue)).toContain('Made by a test.');
    expect(JSON.stringify(last?.afterValue)).toContain(`Renamed test type ${STAMP}`);
  });

  it('writes no audit entry when nothing actually changed', async () => {
    const before = (await auditEntries(typeId)).length;
    const res = await put(`${BASE}/${typeId}`, {
      name: `Renamed test type ${STAMP}`,
      description: null,
    });
    expect(res.status).toBe(200);
    expect((await auditEntries(typeId)).length).toBe(before);
  });

  it('refuses a name another type already uses (capitals ignored)', async () => {
    const other = await prisma.claimType.findFirstOrThrow({ where: { id: { not: typeId } } });
    const res = await put(`${BASE}/${typeId}`, {
      name: other.name.toUpperCase(),
      description: null,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.fieldErrors.name).toBeTruthy();
  });

  it('refuses bad entries and answers 404 for a type that does not exist', async () => {
    const bad = await put(`${BASE}/${typeId}`, { name: 'A', description: null });
    expect(bad.status).toBe(400);
    expect(errorCode(bad.body)).toBe('VALIDATION_ERROR');

    const missing = await put(`${BASE}/00000000-0000-4000-8000-000000000000`, {
      name: 'Nothing here',
      description: null,
    });
    expect(missing.status).toBe(404);
  });
});

// ------------------------------------------------------------
// SECTION 5: On and off
// ------------------------------------------------------------
describe('switching a type on and off for new claims', () => {
  it('switches on, then off, recording each change once', async () => {
    const before = (await auditEntries(typeId)).length;

    const on = await post(`${BASE}/${typeId}/activate`);
    expect(on.status).toBe(200);
    expect(on.body.claimType.isActive).toBe(true);

    const again = await post(`${BASE}/${typeId}/activate`);
    expect(again.body.claimType.isActive).toBe(true);

    const off = await post(`${BASE}/${typeId}/deactivate`);
    expect(off.status).toBe(200);
    expect(off.body.claimType.isActive).toBe(false);

    // Two real changes, and the repeated "activate" recorded nothing.
    expect((await auditEntries(typeId)).length).toBe(before + 2);
    expect((await prisma.claimType.findUniqueOrThrow({ where: { id: typeId } })).isActive).toBe(
      false,
    );
  });
});

// ------------------------------------------------------------
// SECTION 6: The checklist
// ------------------------------------------------------------
describe('the checklist', () => {
  let a = '';
  let b = '';
  let c = '';

  it('adds items at the end, in order, and records each one', async () => {
    const first = await post(`${BASE}/${typeId}/documents`, {
      name: 'Police report',
      description: 'From the station.',
      isRequired: true,
    });
    expect(first.status).toBe(201);
    await post(`${BASE}/${typeId}/documents`, {
      name: 'Photos',
      description: '',
      isRequired: false,
    });
    await post(`${BASE}/${typeId}/documents`, {
      name: 'Repair quote',
      isRequired: true,
      description: null,
    });

    const checklist = (await mine()).checklist;
    expect(checklist.map((item) => item.name)).toEqual(['Police report', 'Photos', 'Repair quote']);
    expect(checklist.map((item) => item.isRequired)).toEqual([true, false, true]);
    [a, b, c] = checklist.map((item) => item.id) as [string, string, string];

    const entry = (await auditEntries(a)).at(-1);
    expect(entry?.entityType).toBe('RequiredDocument');
    expect(entry?.detail).toContain('Police report');
  });

  it('refuses a second item with the same name (capitals ignored)', async () => {
    const res = await post(`${BASE}/${typeId}/documents`, {
      name: 'POLICE REPORT',
      description: null,
      isRequired: false,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.fieldErrors.name).toBeTruthy();
  });

  it('edits an item and records before and after', async () => {
    const res = await put(`${BASE}/${typeId}/documents/${b}`, {
      name: 'Photos of the damage',
      description: 'At least three.',
      isRequired: true,
    });
    expect(res.status).toBe(200);
    const item = (res.body.claimType as ClaimTypeSettingsRow).checklist.find((row) => row.id === b);
    expect(item).toMatchObject({ name: 'Photos of the damage', isRequired: true });

    const entry = (await auditEntries(b)).at(-1);
    expect(JSON.stringify(entry?.beforeValue)).toContain('"isRequired":false');
    expect(JSON.stringify(entry?.afterValue)).toContain('"isRequired":true');
  });

  it('will not touch an item that belongs to another claim type', async () => {
    const res = await put(`${BASE}/${typeId}/documents/${seededItemId}`, {
      name: 'Sneaky rename',
      description: null,
      isRequired: true,
    });
    expect(res.status).toBe(404);
    const still = await prisma.requiredDocument.findUniqueOrThrow({ where: { id: seededItemId } });
    expect(still.name).not.toBe('Sneaky rename');
    expect(still.claimTypeId).toBe(seededTypeId);
  });

  it('puts the checklist in a new order', async () => {
    const res = await put(`${BASE}/${typeId}/documents/order`, { ids: [c, a, b] });
    expect(res.status).toBe(200);
    expect((await mine()).checklist.map((item) => item.id)).toEqual([c, a, b]);
  });

  it('refuses an order that leaves an item out, repeats one or includes a stranger', async () => {
    for (const ids of [
      [c, a],
      [c, a, a],
      [c, a, seededItemId],
    ]) {
      const res = await put(`${BASE}/${typeId}/documents/order`, { ids });
      expect(res.status).toBe(409);
    }
    expect((await mine()).checklist.map((item) => item.id)).toEqual([c, a, b]);
  });

  it('removes an item nobody has uploaded a file for', async () => {
    const res = await del(`${BASE}/${typeId}/documents/${c}`);
    expect(res.status).toBe(200);
    expect((await mine()).checklist.map((item) => item.id)).toEqual([a, b]);
    expect(await prisma.requiredDocument.findUnique({ where: { id: c } })).toBeNull();
    expect((await auditEntries(c)).at(-1)?.detail).toContain('Removed');
  });

  it('will not remove an item that customers have uploaded files against', async () => {
    const claim = await prisma.claim.create({
      data: { claimTypeId: typeId, customerId },
      select: { id: true },
    });
    // Only the record is needed: removing an item looks at the database, never at the file on disk.
    // The record is deleted again straight away (see "finally"), so nothing lingers for other tests.
    const content = Buffer.from('%PDF-1.4\n%test\n');
    const storedName = `ct-test-${STAMP}.pdf`;
    const document = await prisma.claimDocument.create({
      data: {
        claimId: claim.id,
        requiredDocumentId: a,
        uploadedById: customerId,
        originalName: 'report.pdf',
        storedName,
        mimeType: 'application/pdf',
        sizeBytes: content.length,
        checksumSha256: createHash('sha256').update(content).digest('hex'),
      },
    });

    try {
      const listed = (await mine()).checklist.find((item) => item.id === a);
      expect(listed?.fileCount).toBe(1);
      expect((await mine()).claimCount).toBe(1);

      const res = await del(`${BASE}/${typeId}/documents/${a}`);
      expect(res.status).toBe(409);
      expect(errorMessage(res.body)).toMatch(/uploaded 1 file/);
      expect(await prisma.requiredDocument.findUnique({ where: { id: a } })).not.toBeNull();
    } finally {
      // Removed straight away, so the record does not linger while other tests run.
      await prisma.claimDocument.delete({ where: { id: document.id } });
    }

    // It can still be made optional instead.
    const soften = await put(`${BASE}/${typeId}/documents/${a}`, {
      name: 'Police report',
      description: null,
      isRequired: false,
    });
    expect(soften.status).toBe(200);
  });

  it('stops a checklist from growing past its limit', async () => {
    await prisma.requiredDocument.createMany({
      data: Array.from({ length: MAX_CHECKLIST_ITEMS }, (_, index) => ({
        claimTypeId: fullTypeId,
        name: `Item ${index + 1}`,
        sortOrder: index + 1,
      })),
    });
    const res = await post(`${BASE}/${fullTypeId}/documents`, {
      name: 'One too many',
      description: null,
      isRequired: false,
    });
    expect(res.status).toBe(409);
    expect(errorMessage(res.body)).toContain(String(MAX_CHECKLIST_ITEMS));
  });
});
