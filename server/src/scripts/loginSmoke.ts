/**
 * ============================================================
 * FILE: server/src/scripts/loginSmoke.ts
 * PURPOSE: A temporary live check of login, logout, session and lockout.
 * USED BY: you, by hand, while "npm run dev" is running in another window.
 * HOW IT WORKS (plain English): signs in as demo users over real HTTP, tries wrong passwords,
 *   locks an account on purpose, and prints PASS or FAIL. It unlocks the account at the end.
 *   NOTE: it adds about 10 entries to the audit log. They are permanent by design; "npm run
 *   db:reset" gives a clean slate. The login rate limit allows 10 failures per 15 minutes per
 *   computer and this script uses 8, so if you see a 429, restart "npm run dev" and run it again.
 * RELATED REQUIREMENT: Section 5.1 (authentication, lockout); Section 5.4 (audit)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import { env } from '../config/env';
import { prisma } from '../db/prisma';

const BASE = `http://localhost:${env.PORT}`;
const DEMO_PASSWORD = 'ClaimTrack#2026'; // the synthetic demo password from the seed (not a real secret)
const CUSTOMER = 'kojo.appiah@claimtrack.demo';
const OFFICER = 'yaw.darko@claimtrack.demo'; // the account we lock on purpose

type Reply = {
  status: number;
  text: string;
  json: Record<string, unknown> | null;
  setCookie: string[];
};

function check(label: string, ok: boolean): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) process.exitCode = 1;
}

/** Reads the reply text as JSON; returns null if it is empty or not JSON. */
function parseJson(text: string): Record<string, unknown> | null {
  try {
    return text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function call(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Reply> {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    text,
    json: parseJson(text),
    setCookie: response.headers.getSetCookie(),
  };
}

const errorCode = (r: Reply): string | undefined =>
  (r.json?.error as { code?: string } | undefined)?.code;
const errorMessage = (r: Reply): string | undefined =>
  (r.json?.error as { message?: string } | undefined)?.message;
const login = (email: string, password: string): Promise<Reply> =>
  call('POST', '/api/auth/login', { email, password });

async function main(): Promise<void> {
  const startedAt = new Date();

  try {
    // ---- Bad sign-ins give one vague answer ----
    const wrong = await login(CUSTOMER, 'definitely-wrong-1');
    check(
      'wrong password: 401 INVALID_CREDENTIALS',
      wrong.status === 401 && errorCode(wrong) === 'INVALID_CREDENTIALS',
    );
    const unknown = await login('nobody@claimtrack.demo', 'definitely-wrong-1');
    check(
      'unknown email gives the identical answer',
      unknown.status === 401 && errorMessage(unknown) === errorMessage(wrong),
    );

    // ---- Not signed in ----
    const anon = await call('GET', '/api/auth/me');
    check(
      '"who am I" without signing in: 401',
      anon.status === 401 && errorCode(anon) === 'UNAUTHENTICATED',
    );

    // ---- A good sign-in ----
    const ok = await login(CUSTOMER, DEMO_PASSWORD);
    const cookieLine = ok.setCookie.find((line) => line.startsWith('ct_session=')) ?? '';
    const payload = ok.json as {
      user?: { email?: string; role?: string };
      csrfToken?: string;
    } | null;
    check(
      'correct password: 200 with user and CSRF token',
      ok.status === 200 && payload?.user?.email === CUSTOMER && !!payload.csrfToken,
    );
    check(
      'session cookie is HttpOnly and SameSite=Lax',
      /HttpOnly/i.test(cookieLine) && /SameSite=Lax/i.test(cookieLine),
    );
    check('the response never contains a password hash', !/passwordHash|argon2/i.test(ok.text));

    const cookie = cookieLine.split(';')[0] ?? '';
    const me = await call('GET', '/api/auth/me', undefined, { Cookie: cookie });
    check(
      '"who am I" with the cookie: 200',
      me.status === 200 &&
        (me.json as { user?: { email?: string } } | null)?.user?.email === CUSTOMER,
    );

    // ---- Sign out ----
    const noToken = await call('POST', '/api/auth/logout', undefined, { Cookie: cookie });
    check(
      'logout without the CSRF token: 403',
      noToken.status === 403 && errorCode(noToken) === 'CSRF_FAILED',
    );
    const out = await call('POST', '/api/auth/logout', undefined, {
      Cookie: cookie,
      [CSRF_HEADER_NAME]: payload?.csrfToken ?? '',
    });
    check('logout with the token: 204', out.status === 204);
    const after = await call('GET', '/api/auth/me', undefined, { Cookie: cookie });
    check('the old cookie is dead after logout', after.status === 401);

    // ---- Lockout: 5 wrong passwords lock the account ----
    const attempts: number[] = [];
    for (let i = 1; i <= 5; i++) attempts.push((await login(OFFICER, `wrong-guess-${i}`)).status);
    check(
      'attempts 1-4 are 401 and attempt 5 locks (423)',
      attempts.slice(0, 4).every((s) => s === 401) && attempts[4] === 423,
    );
    const lockedGood = await login(OFFICER, DEMO_PASSWORD);
    check(
      'while locked, even the CORRECT password is refused (423)',
      lockedGood.status === 423 && errorCode(lockedGood) === 'ACCOUNT_LOCKED',
    );

    // ---- The audit trail saw all of it ----
    const count = (action: 'LOGIN_SUCCESS' | 'LOGIN_FAILED' | 'LOGOUT') =>
      prisma.auditLog.count({ where: { action, createdAt: { gte: startedAt } } });
    const [successes, failures, logouts] = await Promise.all([
      count('LOGIN_SUCCESS'),
      count('LOGIN_FAILED'),
      count('LOGOUT'),
    ]);
    check(
      'audit trail recorded the sign-in, the failures and the logout',
      successes >= 1 && failures >= 7 && logouts >= 1,
    );
  } finally {
    // Unlock the officer so the demo account works again.
    await prisma.user.update({
      where: { email: OFFICER },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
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
