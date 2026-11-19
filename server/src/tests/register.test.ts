/**
 * ============================================================
 * FILE: server/src/tests/register.test.ts
 * PURPOSE: Tests customer registration.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): registers a new customer, tries to sneak in an admin role, and
 *   tries bad input and a duplicate. It makes 4 sign-up requests, under the limit of 5.
 * RELATED REQUIREMENT: Section 5.1 (registration); Act 843 (recorded consent)
 * ============================================================
 */

import { PRIVACY_NOTICE_VERSION } from '@claimtrack/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, prisma, sessionCookieLine } from './helpers';

const email = `new.customer.${Date.now()}@claimtrack.demo`;
const valid = {
  firstName: 'Ama',
  lastName: 'Mensah',
  email,
  phone: '024 123 4567',
  password: DEMO_PASSWORD,
  confirmPassword: DEMO_PASSWORD,
  acceptPrivacyNotice: true,
};
const register = (body: object) => request(app).post('/api/auth/register').send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

describe('customer registration', () => {
  it('creates a customer and signs them in, ignoring a sneaked-in admin role', async () => {
    const res = await register({ ...valid, role: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('CUSTOMER');
    expect(res.body.csrfToken).toBeTruthy();
    expect(sessionCookieLine(res)).toMatch(/HttpOnly/i);
  });

  it('saves the right things: standard phone, Argon2id hash, consent with time and version', async () => {
    const saved = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { customerProfile: true },
    });
    expect(saved.role).toBe('CUSTOMER');
    expect(saved.phone).toBe('+233241234567');
    expect(saved.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(saved.customerProfile?.consentVersion).toBe(PRIVACY_NOTICE_VERSION);
    expect(Date.now() - (saved.customerProfile?.consentAcceptedAt.getTime() ?? 0)).toBeLessThan(
      60_000,
    );
  });

  it('records the account creation in the audit trail', async () => {
    const saved = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(
      await prisma.auditLog.count({ where: { action: 'USER_CREATED', entityId: saved.id } }),
    ).toBe(1);
  });

  it('refuses a duplicate email with a message on the email field', async () => {
    const res = await register(valid);
    expect(res.status).toBe(409);
    expect(fieldErrors(res.body).email).toBeTruthy();
  });

  it('refuses a weak password and missing consent, naming each field', async () => {
    const res = await register({
      ...valid,
      email: `weak.${email}`,
      password: 'short',
      confirmPassword: 'short',
      acceptPrivacyNotice: false,
    });
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).password).toBeTruthy();
    expect(fieldErrors(res.body).acceptPrivacyNotice).toBeTruthy();
  });

  it('refuses passwords that do not match', async () => {
    const res = await register({
      ...valid,
      email: `mismatch.${email}`,
      confirmPassword: 'Different#2026',
    });
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).confirmPassword).toBeTruthy();
  });

  it('lets the new customer sign in afterwards', async () => {
    const res = await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
    expect(res.status).toBe(200);
  });
});
