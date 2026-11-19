/**
 * ============================================================
 * FILE: server/src/scripts/csrfSmoke.ts
 * PURPOSE: A temporary live check that CSRF protection blocks forged requests.
 * USED BY: you, by hand, while "npm run dev" is running in another window.
 * HOW IT WORKS (plain English): 1) makes a real session for a demo user 2) sends requests
 *   to the running API, some honest and some forged 3) prints PASS when each is handled
 *   correctly 4) deletes the session. A POST to /api/health is used on purpose: that route
 *   does not exist, so "allowed" shows up as 404 and "blocked" as 403 CSRF_FAILED.
 * RELATED REQUIREMENT: Section 5.1 (CSRF protection)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import { SESSION_COOKIE_NAME } from '../auth/sessionCookie';
import { createSession, revokeSessionByToken } from '../auth/sessions';
import { env } from '../config/env';
import { prisma } from '../db/prisma';

const BASE = `http://localhost:${env.PORT}`;
const EVIL = 'https://evil.example';

type Outcome = { status: number; code?: string };

function check(label: string, ok: boolean): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) process.exitCode = 1;
}

/** Sends a POST with the given headers; returns the status and the error code (if any). */
async function post(headers: Record<string, string>): Promise<Outcome> {
  const response = await fetch(`${BASE}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: '{}',
  });
  const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  return { status: response.status, code: body?.error?.code };
}

const isBlocked = (o: Outcome): boolean => o.status === 403 && o.code === 'CSRF_FAILED';
const isAllowed = (o: Outcome): boolean => o.status === 404 && o.code === 'NOT_FOUND'; // got past CSRF, no such route

async function main(): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: 'kojo.appiah@claimtrack.demo' } });
  if (!user) throw new Error('Demo user not found. Did the seed run?');

  const session = await createSession(prisma, user.id);
  const cookie = `${SESSION_COOKIE_NAME}=${session.token}`;
  const honest = { Cookie: cookie, [CSRF_HEADER_NAME]: session.csrfToken };

  try {
    check('logged in, no token: blocked', isBlocked(await post({ Cookie: cookie })));
    check(
      'logged in, wrong token: blocked',
      isBlocked(await post({ Cookie: cookie, [CSRF_HEADER_NAME]: 'wrong' })),
    );
    check('logged in, right token: allowed', isAllowed(await post(honest)));
    check(
      'right token but sent from another website: blocked',
      isBlocked(await post({ ...honest, Origin: EVIL })),
    );
    check(
      'right token from our own website: allowed',
      isAllowed(await post({ ...honest, Origin: env.CLIENT_ORIGIN })),
    );
    check('not logged in (like the login page): allowed through', isAllowed(await post({})));
    check('not logged in, from another website: blocked', isBlocked(await post({ Origin: EVIL })));

    const read = await fetch(`${BASE}/api/health`, { headers: { Cookie: cookie } });
    check('reading data (GET) needs no token', read.status === 200);
  } finally {
    await revokeSessionByToken(prisma, session.token);
  }
}

main()
  .catch((error: unknown) => {
    const refused = error instanceof Error && error.cause !== undefined;
    console.error(
      refused
        ? 'Could not reach the API. Start it first with "npm run dev" in another window.'
        : error,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
