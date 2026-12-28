/**
 * ============================================================
 * FILE: server/src/tests/profile.test.ts
 * PURPOSE: Proves the profile page's routes are safe: you can read and correct only YOUR OWN name and phone,
 *   you can change your password only by proving the old one, and every change leaves a trace.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): creates brand-new customers (so the demo accounts are never changed) and
 *   tries the routes: signed out, without the CSRF token, with bad input, with extra fields such as "role",
 *   with a wrong current password (including until the account locks), and with a correct change. It then
 *   checks the audit log, that the new password works, that the old one does not, and that a second sign-in
 *   of the same person is ended while the current one stays.
 * RELATED REQUIREMENT: Section 5.1 (passwords, sessions, lockout); Section 5.4 (audit); Act 843 (correct your details)
 * ============================================================
 */

import { CSRF_HEADER_NAME, PRIVACY_NOTICE_VERSION } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../auth/sessions';
import { hashPassword } from '../security/password';
import { app, DEMO_PASSWORD, errorCode, prisma, type Session } from './helpers';

type Person = { session: Session; userId: string; email: string };

let counter = 0;

let knownHash = '';
beforeAll(async () => {
  knownHash = await hashPassword(DEMO_PASSWORD); // hashed once, because Argon2id is slow on purpose
});

/**
 * Makes a brand-new customer (so demo data is never disturbed) and signs them in. The account is written
 * straight to the database, NOT through the register page, because the register page allows only a few
 * sign-ups per hour from one address and this file needs a dozen people.
 */
async function registerCustomer(label: string): Promise<Person> {
  counter += 1;
  const email = `${label}.${Date.now()}.${counter}@claimtrack.demo`;
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: knownHash,
      role: 'CUSTOMER',
      firstName: 'Profile',
      lastName: 'Tester',
      phone: '+233245550103',
      customerProfile: {
        create: { consentAcceptedAt: new Date(), consentVersion: PRIVACY_NOTICE_VERSION },
      },
    },
    select: { id: true },
  });
  const created = await createSession(prisma, user.id);
  const agent = request.agent(app).set('Cookie', `ct_session=${created.token}`);
  return { session: { agent, csrfToken: created.csrfToken }, userId: user.id, email };
}

const put = (s: Session, url: string, body: unknown) =>
  s.agent
    .put(url)
    .set(CSRF_HEADER_NAME, s.csrfToken)
    .send(body as object);
const post = (s: Session, url: string, body: unknown) =>
  s.agent
    .post(url)
    .set(CSRF_HEADER_NAME, s.csrfToken)
    .send(body as object);

const auditCount = (
  userId: string,
  action: 'PROFILE_UPDATED' | 'PASSWORD_CHANGED' | 'PASSWORD_CHANGE_FAILED',
) => prisma.auditLog.count({ where: { actorId: userId, action } });

// ------------------------------------------------------------
// Reading and correcting name and phone
// ------------------------------------------------------------
describe('my profile', () => {
  it('is for signed-in people only', async () => {
    expect((await request(app).get('/api/auth/profile')).status).toBe(401);
    // Signed out AND without a token: the CSRF check answers first; either way nothing changes.
    expect([401, 403]).toContain(
      (
        await request(app)
          .put('/api/auth/profile')
          .send({ firstName: 'A', lastName: 'B', phone: '' })
      ).status,
    );
  });

  it('shows my own details and the privacy notice I accepted, and never a password hash', async () => {
    const me = await registerCustomer('profile.read');
    const res = await me.session.agent.get('/api/auth/profile');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      firstName: 'Profile',
      lastName: 'Tester',
      email: me.email,
      role: 'CUSTOMER',
      phone: '+233245550103',
    });
    expect(res.body.consent.version).toBeTruthy();
    expect(res.body.consent.acceptedAt).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/i);
  });

  it('refuses a forged change that has no CSRF token', async () => {
    const me = await registerCustomer('profile.csrf');
    const res = await me.session.agent
      .put('/api/auth/profile')
      .send({ firstName: 'Evil', lastName: 'Change', phone: '024 555 0199' });
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });

  it('saves a corrected name and phone, in the standard form, and audits WHICH fields changed', async () => {
    const me = await registerCustomer('profile.save');
    const res = await put(me.session, '/api/auth/profile', {
      firstName: '  Akua ',
      lastName: 'Boateng',
      phone: '020 111 2222',
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ firstName: 'Akua', lastName: 'Boateng' });

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: me.userId } });
    expect(stored.phone).toBe('+233201112222');

    // "Who am I" shows the new name straight away.
    const who = await me.session.agent.get('/api/auth/me');
    expect(who.body.user.firstName).toBe('Akua');

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { actorId: me.userId, action: 'PROFILE_UPDATED' },
    });
    expect(entry.detail).toContain('Changed: name, phone');
    // The log says which fields changed, not what they were changed to.
    expect(entry.detail).not.toContain('Akua');
    expect(entry.detail).not.toContain('2222');
  });

  it('writes no audit entry when nothing actually changed', async () => {
    const me = await registerCustomer('profile.same');
    const res = await put(me.session, '/api/auth/profile', {
      firstName: 'Profile',
      lastName: 'Tester',
      phone: '024 555 0103',
    });
    expect(res.status).toBe(200);
    expect(await auditCount(me.userId, 'PROFILE_UPDATED')).toBe(0);
  });

  it('keeps a customer phone number mandatory', async () => {
    const me = await registerCustomer('profile.phone');
    const res = await put(me.session, '/api/auth/profile', {
      firstName: 'Profile',
      lastName: 'Tester',
      phone: '',
    });
    expect(res.status).toBe(400);
    expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
    expect(res.body.error.fieldErrors.phone).toBeTruthy();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: me.userId } })).phone).toBe(
      '+233245550103',
    );
  });

  it('rejects bad input with a message for each field', async () => {
    const me = await registerCustomer('profile.bad');
    const res = await put(me.session, '/api/auth/profile', {
      firstName: '',
      lastName: 'Tester',
      phone: '12345',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fieldErrors.firstName).toBeTruthy();
    expect(res.body.error.fieldErrors.phone).toBeTruthy();
  });

  it('cannot be used to change the email or the role', async () => {
    const me = await registerCustomer('profile.role');
    const res = await put(me.session, '/api/auth/profile', {
      firstName: 'Profile',
      lastName: 'Tester',
      phone: '024 555 0103',
      role: 'ADMIN',
      email: 'someone.else@claimtrack.demo',
      status: 'DEACTIVATED',
    });
    expect(res.status).toBe(200);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: me.userId } });
    expect(stored.role).toBe('CUSTOMER');
    expect(stored.email).toBe(me.email);
    expect(stored.status).toBe('ACTIVE');
  });

  it("only ever changes the caller's own account", async () => {
    const first = await registerCustomer('profile.own1');
    const second = await registerCustomer('profile.own2');
    await put(first.session, '/api/auth/profile', {
      firstName: 'Changed',
      lastName: 'Name',
      phone: '024 555 0103',
    });
    const other = await prisma.user.findUniqueOrThrow({ where: { id: second.userId } });
    expect(other.firstName).toBe('Profile');
  });
});

// ------------------------------------------------------------
// Changing the password
// ------------------------------------------------------------
describe('changing my password', () => {
  const NEW_PASSWORD = 'Brand#New2027pass';

  it('is for signed-in people only', async () => {
    expect((await request(app).post('/api/auth/password').send({})).status).toBeGreaterThanOrEqual(
      401,
    );
  });

  it('refuses a weak, mismatched or unchanged new password before touching anything', async () => {
    const me = await registerCustomer('password.rules');
    const cases = [
      { newPassword: 'short1', confirmPassword: 'short1' },
      { newPassword: NEW_PASSWORD, confirmPassword: 'Different#2027xyz' },
      { newPassword: DEMO_PASSWORD, confirmPassword: DEMO_PASSWORD },
    ];
    for (const change of cases) {
      const res = await post(me.session, '/api/auth/password', {
        currentPassword: DEMO_PASSWORD,
        ...change,
      });
      expect(res.status).toBe(400);
      expect(errorCode(res.body)).toBe('VALIDATION_ERROR');
    }
    expect(await auditCount(me.userId, 'PASSWORD_CHANGED')).toBe(0);
  });

  it('refuses a wrong current password, counts it, and records it', async () => {
    const me = await registerCustomer('password.wrong');
    const res = await post(me.session, '/api/auth/password', {
      currentPassword: 'not-my-password-1',
      newPassword: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fieldErrors.currentPassword).toBeTruthy();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: me.userId } })).failedLoginCount,
    ).toBe(1);
    expect(await auditCount(me.userId, 'PASSWORD_CHANGE_FAILED')).toBe(1);

    // The old password still works, so nothing changed.
    const stillOld = await request(app)
      .post('/api/auth/login')
      .send({ email: me.email, password: DEMO_PASSWORD });
    expect(stillOld.status).toBe(200);
  });

  it('locks the account after 5 wrong current passwords, like a sign-in would', async () => {
    const me = await registerCustomer('password.lock');
    const statuses: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await post(me.session, '/api/auth/password', {
        currentPassword: `wrong-guess-${i}`,
        newPassword: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 423]);

    // Even the correct current password is now refused until the lock ends.
    const locked = await post(me.session, '/api/auth/password', {
      currentPassword: DEMO_PASSWORD,
      newPassword: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(locked.status).toBe(423);
    expect(errorCode(locked.body)).toBe('ACCOUNT_LOCKED');
  });

  it('changes the password, keeps this sign-in, ends the others, and audits it without the password', async () => {
    const me = await registerCustomer('password.ok');

    // A second sign-in of the same person (for example on a phone).
    const phone = request.agent(app);
    const second = await phone
      .post('/api/auth/login')
      .send({ email: me.email, password: DEMO_PASSWORD });
    expect(second.status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(200);

    const res = await post(me.session, '/api/auth/password', {
      currentPassword: DEMO_PASSWORD,
      newPassword: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(204);

    // This sign-in carries on; the other one has been ended.
    expect((await me.session.agent.get('/api/auth/me')).status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(401);

    // The new password works and the old one no longer does.
    const withNew = await request(app)
      .post('/api/auth/login')
      .send({ email: me.email, password: NEW_PASSWORD });
    expect(withNew.status).toBe(200);
    const withOld = await request(app)
      .post('/api/auth/login')
      .send({ email: me.email, password: DEMO_PASSWORD });
    expect(withOld.status).toBe(401);

    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { actorId: me.userId, action: 'PASSWORD_CHANGED' },
    });
    expect(entry.detail).toContain('1 other sign-in(s) ended');
    expect(JSON.stringify(entry)).not.toContain(NEW_PASSWORD);
    expect(JSON.stringify(entry)).not.toContain(DEMO_PASSWORD);
  });
});
