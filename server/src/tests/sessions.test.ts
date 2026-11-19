/**
 * ============================================================
 * FILE: server/src/tests/sessions.test.ts
 * PURPOSE: Tests the session rules directly against the test database.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): creates sessions for a demo user and tries to misuse them:
 *   tampering, logging out, idling too long, expiring.
 * RELATED REQUIREMENT: Section 5.1 (sessions: hashed tickets, idle and absolute timeouts)
 * ============================================================
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createSession,
  findValidSession,
  purgeExpiredSessions,
  revokeSessionByToken,
} from '../auth/sessions';
import { EMAILS, prisma } from './helpers';

const HOUR = 3_600_000;
let userId = '';

beforeAll(async () => {
  userId = (await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.customer } })).id;
  await prisma.session.deleteMany({ where: { userId } });
});
afterAll(async () => {
  await prisma.session.deleteMany({ where: { userId } });
});

describe('sessions', () => {
  it('accepts a fresh session and carries its CSRF token', async () => {
    const session = await createSession(prisma, userId);
    const found = await findValidSession(prisma, session.token);
    expect(found?.user.email).toBe(EMAILS.customer);
    expect(found?.csrfToken).toBe(session.csrfToken);
  });

  it('rejects a tampered ticket', async () => {
    const session = await createSession(prisma, userId);
    expect(await findValidSession(prisma, `${session.token}x`)).toBeNull();
  });

  it('stores a hash of the ticket, never the ticket itself', async () => {
    const session = await createSession(prisma, userId);
    expect(await prisma.session.findUnique({ where: { id: session.token } })).toBeNull();
  });

  it('rejects a session after logout', async () => {
    const session = await createSession(prisma, userId);
    await revokeSessionByToken(prisma, session.token);
    expect(await findValidSession(prisma, session.token)).toBeNull();
  });

  it('rejects a session that has been idle too long', async () => {
    await prisma.session.deleteMany({ where: { userId } });
    const session = await createSession(prisma, userId);
    await prisma.session.updateMany({
      where: { userId },
      data: { lastSeenAt: new Date(Date.now() - 2 * HOUR) },
    });
    expect(await findValidSession(prisma, session.token)).toBeNull();
  });

  it('rejects a session past its absolute limit', async () => {
    await prisma.session.deleteMany({ where: { userId } });
    const session = await createSession(prisma, userId);
    await prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - HOUR) },
    });
    expect(await findValidSession(prisma, session.token)).toBeNull();
  });

  it('cleans up expired sessions', async () => {
    await prisma.session.deleteMany({ where: { userId } });
    await createSession(prisma, userId);
    await prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - HOUR) },
    });
    await purgeExpiredSessions(prisma);
    expect(await prisma.session.count({ where: { userId } })).toBe(0);
  });
});
