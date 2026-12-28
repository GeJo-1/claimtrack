/**
 * ============================================================
 * FILE: server/src/tests/users.test.ts
 * PURPOSE: Proves the administrator's user management is safe: only administrators can use it, every change
 *   is recorded, sign-ins end when they should, and the safety rules hold (no acting on yourself, customers
 *   stay customers, claims holders keep their claims).
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): signs in as the demo administrator and calls the real addresses. Other people
 *   are made fresh for each test (so the demo accounts are never changed), and a session for them is created
 *   directly in the database, so the test does not need many real sign-ins (the sign-in route has a rate
 *   limit). Staff accounts made for a test are turned into harmless deactivated customer accounts at the end,
 *   so other tests that count officers and supervisors are not disturbed.
 * RELATED REQUIREMENT: Section 5.2 (roles, user management); Section 5.4 (audit); Goal 4 (accountability)
 * ============================================================
 */

import {
  CSRF_HEADER_NAME,
  OPEN_STATUSES,
  passwordSchema,
  type AuditAction,
  type Role,
} from '@claimtrack/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../auth/sessions';
import { hashPassword, verifyPassword } from '../security/password';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

// ------------------------------------------------------------
// SECTION 1: Helpers
// ------------------------------------------------------------
let admin: Session;
let adminId = '';
let knownHash = '';
let counter = 0;
const toRetire: string[] = [];

beforeAll(async () => {
  admin = await signIn(EMAILS.admin);
  adminId = (await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.admin } })).id;
  knownHash = await hashPassword(DEMO_PASSWORD);
});

/** Turns every staff account made here into a harmless deactivated customer (the audit log keeps the history). */
afterAll(async () => {
  await prisma.user.updateMany({
    where: { id: { in: toRetire } },
    data: { role: 'CUSTOMER', status: 'DEACTIVATED' },
  });
});

type Person = { id: string; email: string; cookie: string; csrfToken: string };

/** Makes a fresh account whose password is the demo password, with a live session. */
async function makePerson(role: Role): Promise<Person> {
  counter += 1;
  const email = `um.${role.toLowerCase()}.${Date.now()}.${counter}@claimtrack.demo`;
  const user = await prisma.user.create({
    data: { email, passwordHash: knownHash, role, firstName: 'Test', lastName: `Person${counter}` },
  });
  if (role !== 'CUSTOMER') toRetire.push(user.id);
  const session = await createSession(prisma, user.id);
  return {
    id: user.id,
    email,
    cookie: `ct_session=${session.token}`,
    csrfToken: session.csrfToken,
  };
}

const whoAmI = async (person: Person): Promise<number> =>
  (await request(app).get('/api/auth/me').set('Cookie', person.cookie)).status;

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

const auditOf = (action: AuditAction, entityId: string) =>
  prisma.auditLog.findFirst({
    where: { action, entityId },
    orderBy: { id: 'desc' },
  });

const PASSWORD_SHAPE = /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/;

// ------------------------------------------------------------
// SECTION 2: Who may use it
// ------------------------------------------------------------
describe('only administrators can manage users', () => {
  it('refuses a stranger', async () => {
    expect((await request(app).get('/api/users')).status).toBe(401);
  });

  it.each(['CUSTOMER', 'CLAIMS_OFFICER', 'SUPERVISOR'] as const)(
    'refuses a %s for the list and for creating an account',
    async (role) => {
      const person = await makePerson(role);
      expect((await request(app).get('/api/users').set('Cookie', person.cookie)).status).toBe(403);

      const create = await request(app)
        .post('/api/users')
        .set('Cookie', person.cookie)
        .set(CSRF_HEADER_NAME, person.csrfToken)
        .send({
          firstName: 'Sneaky',
          lastName: 'Admin',
          email: `sneaky.${Date.now()}@claimtrack.demo`,
          phone: '',
          role: 'ADMIN',
        });
      expect(create.status).toBe(403);
      expect(errorCode(create.body)).toBe('FORBIDDEN');

      // Nor can they act on an account (here: switch off the administrator).
      const strike = await request(app)
        .post(`/api/users/${adminId}/deactivate`)
        .set('Cookie', person.cookie)
        .set(CSRF_HEADER_NAME, person.csrfToken);
      expect(strike.status).toBe(403);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).status).toBe(
        'ACTIVE',
      );
    },
  );

  it('refuses a forged request that has no CSRF token', async () => {
    const res = await admin.agent.post(`/api/users/${adminId}/reset-password`);
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });
});

// ------------------------------------------------------------
// SECTION 3: The list
// ------------------------------------------------------------
describe('the user list', () => {
  it('shows every account without hashes or phone numbers, with real open-claim counts for claims staff', async () => {
    const res = await admin.agent.get('/api/users');
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(res.body.users.length);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/i);

    const rows = res.body.users as Record<string, unknown>[];
    for (const row of rows)
      expect(Object.keys(row).sort()).toEqual(
        [
          'createdAt',
          'email',
          'firstName',
          'id',
          'lastLoginAt',
          'lastName',
          'locked',
          'openClaims',
          'role',
          'status',
        ].sort(),
      );

    const officer = rows.find((row) => row.email === EMAILS.officer);
    const expected = await prisma.claim.count({
      where: { assignedOfficerId: String(officer?.id), status: { in: [...OPEN_STATUSES] } },
    });
    expect(officer?.openClaims).toBe(expected);
    expect(rows.find((row) => row.email === EMAILS.customer)?.openClaims).toBeNull();
    expect(rows.find((row) => row.email === EMAILS.admin)?.openClaims).toBeNull();
  });
});

// ------------------------------------------------------------
// SECTION 4: Creating a staff account
// ------------------------------------------------------------
describe('creating a staff account', () => {
  it('makes the account with a one-time password that works, and records it without the password', async () => {
    const email = `um.new.${Date.now()}@claimtrack.demo`;
    const res = await post('/api/users', {
      firstName: ' Ama ',
      lastName: 'Mensah',
      email: email.toUpperCase(),
      phone: '024 123 4567',
      role: 'SUPERVISOR',
      password: 'Hack#Password1', // not a field: must be ignored
    });
    expect(res.status).toBe(201);
    const { user, temporaryPassword } = res.body as {
      user: Record<string, unknown>;
      temporaryPassword: string;
    };
    toRetire.push(String(user.id));

    expect(temporaryPassword).toMatch(PASSWORD_SHAPE);
    expect(passwordSchema.safeParse(temporaryPassword).success).toBe(true);
    expect(user).toMatchObject({
      email,
      firstName: 'Ama',
      role: 'SUPERVISOR',
      status: 'ACTIVE',
      openClaims: 0,
    });

    const stored = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.phone).toBe('+233241234567');
    expect(await verifyPassword(stored.passwordHash, temporaryPassword)).toBe(true);
    expect(await verifyPassword(stored.passwordHash, 'Hack#Password1')).toBe(false);

    const entry = await auditOf('USER_CREATED', stored.id);
    expect(entry?.actorRole).toBe('ADMIN');
    expect(entry?.detail).toContain('Supervisor');
    expect(JSON.stringify(entry)).not.toContain(temporaryPassword);

    // The new person can really sign in, on the staff page.
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: temporaryPassword, portal: 'staff' });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('SUPERVISOR');
  });

  it('refuses an email address that already has an account', async () => {
    const res = await post('/api/users', {
      firstName: 'Copy',
      lastName: 'Cat',
      email: EMAILS.officer.toUpperCase(),
      phone: '',
      role: 'CLAIMS_OFFICER',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.fieldErrors.email).toBeTruthy();
  });

  it('refuses the customer role, a missing role and bad entries, creating nothing', async () => {
    const before = await prisma.user.count();
    const email = `um.bad.${Date.now()}@claimtrack.demo`;
    for (const body of [
      { firstName: 'A', lastName: 'B', email, phone: '', role: 'CUSTOMER' },
      { firstName: 'A', lastName: 'B', email, phone: '' },
      { firstName: '', lastName: 'B', email: 'not-an-email', phone: '12', role: 'ADMIN' },
    ]) {
      const res = await post('/api/users', body);
      expect(res.status).toBe(400);
      expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
    }
    expect(await prisma.user.count()).toBe(before);
  });
});

// ------------------------------------------------------------
// SECTION 5: Changing a role
// ------------------------------------------------------------
describe('changing a role', () => {
  it('changes a staff role, ends their sign-ins, and records before and after', async () => {
    const officer = await makePerson('CLAIMS_OFFICER');
    expect(await whoAmI(officer)).toBe(200);

    const res = await put(`/api/users/${officer.id}/role`, { role: 'SUPERVISOR' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('SUPERVISOR');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: officer.id } })).role).toBe(
      'SUPERVISOR',
    );
    expect(await whoAmI(officer)).toBe(401); // they must sign in again

    const entry = await auditOf('USER_ROLE_CHANGED', officer.id);
    expect(entry?.beforeValue).toEqual({ role: 'CLAIMS_OFFICER' });
    expect(entry?.afterValue).toEqual({ role: 'SUPERVISOR' });

    // A supervisor with no open claims may become an administrator.
    const again = await put(`/api/users/${officer.id}/role`, { role: 'ADMIN' });
    expect(again.status).toBe(200);
  });

  it('refuses to change your own role', async () => {
    const res = await put(`/api/users/${adminId}/role`, { role: 'SUPERVISOR' });
    expect(res.status).toBe(409);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).role).toBe('ADMIN');
  });

  it('keeps customers as customers, and refuses a role that is already held', async () => {
    const customer = await makePerson('CUSTOMER');
    expect((await put(`/api/users/${customer.id}/role`, { role: 'CLAIMS_OFFICER' })).status).toBe(
      409,
    );
    expect((await put(`/api/users/${customer.id}/role`, { role: 'CUSTOMER' })).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: customer.id } })).role).toBe(
      'CUSTOMER',
    );

    const officer = await makePerson('CLAIMS_OFFICER');
    expect((await put(`/api/users/${officer.id}/role`, { role: 'CLAIMS_OFFICER' })).status).toBe(
      409,
    );
  });

  it('will not make someone an administrator while they still hold open claims', async () => {
    const kofi = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.officer } });
    const open = await prisma.claim.count({
      where: { assignedOfficerId: kofi.id, status: { in: [...OPEN_STATUSES] } },
    });
    expect(open, 'the seed should give the demo officer some open claims').toBeGreaterThan(0);

    const res = await put(`/api/users/${kofi.id}/role`, { role: 'ADMIN' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('open claim');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: kofi.id } })).role).toBe(
      'CLAIMS_OFFICER',
    );
  });

  it('answers 404 for an account that does not exist', async () => {
    expect((await put('/api/users/does-not-exist/role', { role: 'SUPERVISOR' })).status).toBe(404);
  });
});

// ------------------------------------------------------------
// SECTION 6: Deactivating and reactivating
// ------------------------------------------------------------
describe('deactivating and reactivating', () => {
  it('switches an account off at once, and back on', async () => {
    const person = await makePerson('CUSTOMER');
    expect(await whoAmI(person)).toBe(200);

    const off = await post(`/api/users/${person.id}/deactivate`);
    expect(off.status).toBe(200);
    expect(off.body.user.status).toBe('DEACTIVATED');
    expect(await whoAmI(person)).toBe(401); // the sign-in ended immediately
    expect((await auditOf('USER_DEACTIVATED', person.id))?.actorRole).toBe('ADMIN');

    // The right password is refused, with the same vague message as any other failure.
    const refused = await request(app)
      .post('/api/auth/login')
      .send({ email: person.email, password: DEMO_PASSWORD, portal: 'customer' });
    expect(refused.status).toBe(401);
    expect(errorCode(refused.body)).toBe('INVALID_CREDENTIALS');

    expect((await post(`/api/users/${person.id}/deactivate`)).status).toBe(409); // already off

    const on = await post(`/api/users/${person.id}/reactivate`);
    expect(on.status).toBe(200);
    expect(on.body.user.status).toBe('ACTIVE');
    expect(await auditOf('USER_REACTIVATED', person.id)).not.toBeNull();
    expect((await post(`/api/users/${person.id}/reactivate`)).status).toBe(409); // already on

    const back = await request(app)
      .post('/api/auth/login')
      .send({ email: person.email, password: DEMO_PASSWORD, portal: 'customer' });
    expect(back.status).toBe(200);
  });

  it('reactivating clears a lock left by wrong passwords', async () => {
    const person = await makePerson('CUSTOMER');
    await prisma.user.update({
      where: { id: person.id },
      data: {
        status: 'DEACTIVATED',
        failedLoginCount: 3,
        lockedUntil: new Date(Date.now() + 600_000),
      },
    });
    expect((await post(`/api/users/${person.id}/reactivate`)).status).toBe(200);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: person.id } });
    expect(stored.lockedUntil).toBeNull();
    expect(stored.failedLoginCount).toBe(0);
  });

  it('refuses to let an administrator deactivate their own account', async () => {
    const res = await post(`/api/users/${adminId}/deactivate`);
    expect(res.status).toBe(409);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: adminId } })).status).toBe('ACTIVE');
  });

  it('can deactivate another administrator, because one active administrator remains', async () => {
    const other = await makePerson('ADMIN');
    const res = await post(`/api/users/${other.id}/deactivate`);
    expect(res.status).toBe(200);
    expect(await whoAmI(other)).toBe(401);
  });
});

// ------------------------------------------------------------
// SECTION 7: Resetting a password
// ------------------------------------------------------------
describe('resetting a password', () => {
  it('gives a new one-time password, ends their sign-ins, clears a lock, and records it without the password', async () => {
    const person = await makePerson('CUSTOMER');
    await prisma.user.update({
      where: { id: person.id },
      data: { failedLoginCount: 3, lockedUntil: new Date(Date.now() + 600_000) },
    });

    const res = await post(`/api/users/${person.id}/reset-password`);
    expect(res.status).toBe(200);
    const temporaryPassword = res.body.temporaryPassword as string;
    expect(temporaryPassword).toMatch(PASSWORD_SHAPE);

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: person.id } });
    expect(await verifyPassword(stored.passwordHash, temporaryPassword)).toBe(true);
    expect(await verifyPassword(stored.passwordHash, DEMO_PASSWORD)).toBe(false);
    expect(stored.lockedUntil).toBeNull();
    expect(stored.failedLoginCount).toBe(0);
    expect(await whoAmI(person)).toBe(401);

    const entry = await auditOf('USER_PASSWORD_RESET', person.id);
    expect(entry?.actorRole).toBe('ADMIN');
    expect(JSON.stringify(entry)).not.toContain(temporaryPassword);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: person.email, password: temporaryPassword, portal: 'customer' });
    expect(login.status).toBe(200);
  });

  it('is not used for your own password, for a deactivated account, or for one that does not exist', async () => {
    expect((await post(`/api/users/${adminId}/reset-password`)).status).toBe(409);

    const off = await makePerson('CUSTOMER');
    await prisma.user.update({ where: { id: off.id }, data: { status: 'DEACTIVATED' } });
    expect((await post(`/api/users/${off.id}/reset-password`)).status).toBe(409);

    expect((await post('/api/users/does-not-exist/reset-password')).status).toBe(404);
  });
});
