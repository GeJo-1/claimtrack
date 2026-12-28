/**
 * ============================================================
 * FILE: server/src/tests/portals.test.ts
 * PURPOSE: Proves the three sign-in pages (customer, staff, administrator) are enforced by the SERVER.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): 1) a correct password typed on the WRONG sign-in page (a customer on the
 *   staff page, an officer on the customer page, an administrator on the staff page) is refused with the
 *   same vague message as a wrong password, and no session is started 2) the refusals are written to the
 *   audit log 3) each kind of person can still sign in on their own page. The refusals come first, because a
 *   successful sign-in resets the failed-attempt counter of the demo account. In total this file makes only
 *   7 sign-in requests, which stays well under the sign-in rate limit.
 * RELATED REQUIREMENT: Section 5.1 (login); Section 4 (roles); Section 5.4 (audit)
 * ============================================================
 */

import request from 'supertest';
import { describe, expect, it } from 'vitest';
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
const VAGUE = 'Email or password is incorrect.';

const login = (email: string, portal: 'customer' | 'staff' | 'admin') =>
  request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD, portal });

describe('the wrong sign-in page', () => {
  const wrongPages = [
    { who: 'a customer on the staff page', email: EMAILS.customer, portal: 'staff' },
    { who: 'an officer on the customer page', email: EMAILS.officer, portal: 'customer' },
    { who: 'an administrator on the staff page', email: EMAILS.admin, portal: 'staff' },
  ] as const;

  for (const { who, email, portal } of wrongPages) {
    it(`refuses ${who}, even with the correct password`, async () => {
      const res = await login(email, portal);
      expect(res.status).toBe(401);
      expect(errorCode(res.body)).toBe('INVALID_CREDENTIALS');
      expect(errorMessage(res.body)).toBe(VAGUE); // never says "wrong page", so nothing is revealed
      expect(sessionCookieLine(res)).toBe('');
    });
  }

  it('writes each refusal to the audit log', async () => {
    const entries = await prisma.auditLog.findMany({
      where: {
        action: 'LOGIN_FAILED',
        createdAt: { gte: startedAt },
        detail: { contains: 'Wrong sign-in page' },
      },
      select: { detail: true },
    });
    const details = entries.map((entry) => entry.detail ?? '');
    expect(details.some((line) => line.includes('staff page, CUSTOMER account'))).toBe(true);
    expect(details.some((line) => line.includes('customer page, CLAIMS_OFFICER account'))).toBe(
      true,
    );
    expect(details.some((line) => line.includes('staff page, ADMIN account'))).toBe(true);
  });
});

describe('the right sign-in page', () => {
  const rightPages = [
    { who: 'a customer', email: EMAILS.customer, portal: 'customer', role: 'CUSTOMER' },
    { who: 'a claims officer', email: EMAILS.officer, portal: 'staff', role: 'CLAIMS_OFFICER' },
    { who: 'a supervisor', email: EMAILS.supervisor, portal: 'staff', role: 'SUPERVISOR' },
    { who: 'an administrator', email: EMAILS.admin, portal: 'admin', role: 'ADMIN' },
  ] as const;

  for (const { who, email, portal, role } of rightPages) {
    it(`lets ${who} sign in on the ${portal} page`, async () => {
      const res = await login(email, portal);
      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe(role);
      expect(sessionCookieLine(res)).toMatch(/HttpOnly/i);
    });
  }
});
