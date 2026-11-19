/**
 * ============================================================
 * FILE: server/src/tests/auth.test.ts
 * PURPOSE: Tests signing in, "who am I", signing out and account lockout.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): signs demo users in over the real routes and tries to break the
 *   rules. It uses 8 failed sign-ins in total, which stays under the rate limit of 10.
 * RELATED REQUIREMENT: Section 5.1 (authentication, lockout); Section 5.4 (audit)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import {
  app,
  DEMO_PASSWORD,
  EMAILS,
  errorCode,
  errorMessage,
  prisma,
  sessionCookieLine,
} from './helpers';

const startedAt = new Date();
const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });

afterAll(async () => {
  // Unlock the account the lockout test locked.
  await prisma.user.update({
    where: { email: EMAILS.lockTarget },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
});

describe('signing in', () => {
  it('refuses a wrong password and an unknown email with the same vague answer', async () => {
    const wrong = await login(EMAILS.customer, 'definitely-wrong-1');
    const unknown = await login('nobody@claimtrack.demo', 'definitely-wrong-1');
    expect(wrong.status).toBe(401);
    expect(errorCode(wrong.body)).toBe('INVALID_CREDENTIALS');
    expect(unknown.status).toBe(401);
    expect(errorMessage(unknown.body)).toBe(errorMessage(wrong.body));
  });

  it('signs in with the right password, with a safe cookie and no password hash in the reply', async () => {
    const res = await login(EMAILS.customer, DEMO_PASSWORD);
    const cookie = sessionCookieLine(res);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(EMAILS.customer);
    expect(res.body.csrfToken).toBeTruthy();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/i);
  });

  it('answers "who am I" only for a signed-in person', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const res = await login(EMAILS.customer, DEMO_PASSWORD);
    const cookie = sessionCookieLine(res).split(';')[0] ?? '';
    const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(EMAILS.customer);
  });
});

describe('signing out', () => {
  it('needs the CSRF token, and kills the session for good', async () => {
    const res = await login(EMAILS.customer, DEMO_PASSWORD);
    const cookie = sessionCookieLine(res).split(';')[0] ?? '';

    const noToken = await request(app).post('/api/auth/logout').set('Cookie', cookie);
    expect(noToken.status).toBe(403);
    expect(errorCode(noToken.body)).toBe('CSRF_FAILED');

    const out = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .set(CSRF_HEADER_NAME, res.body.csrfToken);
    expect(out.status).toBe(204);

    // Replaying the old cookie must fail: the session is gone on the server.
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
  });
});

describe('account lockout', () => {
  it('locks after 5 wrong passwords and then refuses even the correct one', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 5; i++)
      statuses.push((await login(EMAILS.lockTarget, `wrong-guess-${i}`)).status);
    expect(statuses).toEqual([401, 401, 401, 401, 423]);

    const lockedButCorrect = await login(EMAILS.lockTarget, DEMO_PASSWORD);
    expect(lockedButCorrect.status).toBe(423);
    expect(errorCode(lockedButCorrect.body)).toBe('ACCOUNT_LOCKED');
  });
});

describe('audit of sign-ins', () => {
  it('recorded the successes, the failures and the logout', async () => {
    const count = (action: 'LOGIN_SUCCESS' | 'LOGIN_FAILED' | 'LOGOUT') =>
      prisma.auditLog.count({ where: { action, createdAt: { gte: startedAt } } });
    expect(await count('LOGIN_SUCCESS')).toBeGreaterThanOrEqual(3);
    expect(await count('LOGIN_FAILED')).toBeGreaterThanOrEqual(7);
    expect(await count('LOGOUT')).toBeGreaterThanOrEqual(1);
  });
});
