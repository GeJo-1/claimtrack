/**
 * ============================================================
 * FILE: server/src/scripts/registerSmoke.ts
 * PURPOSE: A temporary live check of customer registration.
 * USED BY: you, by hand, while "npm run dev" is running in another window.
 * HOW IT WORKS (plain English): registers a brand new demo customer over real HTTP, tries to
 *   sneak in an admin role, tries bad input and a duplicate, then checks the database.
 *   NOTE: it leaves one "smoke.…@claimtrack.demo" customer behind. That user cannot be deleted
 *   because the audit log is permanent, so use "npm run db:reset" for a clean slate.
 *   The sign-up limit is 5 per hour per computer and this script uses 4: if you see a 429,
 *   restart "npm run dev" and run it again.
 * RELATED REQUIREMENT: Section 5.1 (registration); Act 843 (consent)
 * ============================================================
 */

import { PRIVACY_NOTICE_VERSION } from '@claimtrack/shared';
import { env } from '../config/env';
import { prisma } from '../db/prisma';

const BASE = `http://localhost:${env.PORT}`;

type Reply = { status: number; json: Record<string, unknown> | null; setCookie: string[] };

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
  return {
    status: response.status,
    json: parseJson(await response.text()),
    setCookie: response.headers.getSetCookie(),
  };
}

const fieldErrors = (r: Reply): Record<string, string[]> =>
  (r.json?.error as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors ?? {};

async function main(): Promise<void> {
  const email = `smoke.${Date.now()}@claimtrack.demo`;
  const password = 'ClaimTrack#2026';
  const valid = {
    firstName: 'Smoke',
    lastName: 'Tester',
    email,
    phone: '024 123 4567',
    password,
    confirmPassword: password,
    acceptPrivacyNotice: true,
  };

  // ---- A good registration, with an attempt to sneak in the admin role ----
  const created = await call('POST', '/api/auth/register', { ...valid, role: 'ADMIN' });
  const payload = created.json as {
    user?: { email?: string; role?: string };
    csrfToken?: string;
  } | null;
  const cookieLine = created.setCookie.find((line) => line.startsWith('ct_session=')) ?? '';
  check(
    'registers (201), signed in, role is CUSTOMER even though "ADMIN" was sent',
    created.status === 201 &&
      payload?.user?.role === 'CUSTOMER' &&
      !!payload.csrfToken &&
      /HttpOnly/i.test(cookieLine),
  );

  // ---- What was really saved ----
  const saved = await prisma.user.findUnique({
    where: { email },
    include: { customerProfile: true },
  });
  check(
    'database: role CUSTOMER, phone standardised, hash is Argon2id',
    saved?.role === 'CUSTOMER' &&
      saved.phone === '+233241234567' &&
      saved.passwordHash.startsWith('$argon2id$'),
  );
  check(
    'database: consent recorded with its time and the notice version',
    saved?.customerProfile?.consentVersion === PRIVACY_NOTICE_VERSION &&
      Date.now() - saved.customerProfile.consentAcceptedAt.getTime() < 60_000,
  );

  const me = await call('GET', '/api/auth/me', undefined, {
    Cookie: cookieLine.split(';')[0] ?? '',
  });
  check(
    'the new session works ("who am I" returns the new customer)',
    me.status === 200 && (me.json as { user?: { email?: string } } | null)?.user?.email === email,
  );

  // ---- Refusals ----
  const duplicate = await call('POST', '/api/auth/register', valid);
  check(
    'same email again: 409 with a message on the email field',
    duplicate.status === 409 && !!fieldErrors(duplicate).email,
  );

  const weak = await call('POST', '/api/auth/register', {
    ...valid,
    email: `weak.${email}`,
    password: 'short',
    confirmPassword: 'short',
    acceptPrivacyNotice: false,
  });
  check(
    'weak password and no consent: 400 with messages on both fields',
    weak.status === 400 && !!fieldErrors(weak).password && !!fieldErrors(weak).acceptPrivacyNotice,
  );

  const mismatch = await call('POST', '/api/auth/register', {
    ...valid,
    email: `mismatch.${email}`,
    confirmPassword: 'Different#2026',
  });
  check(
    'passwords that do not match: 400 on confirmPassword',
    mismatch.status === 400 && !!fieldErrors(mismatch).confirmPassword,
  );

  // ---- Audit and sign-in ----
  const audit = saved
    ? await prisma.auditLog.count({ where: { action: 'USER_CREATED', entityId: saved.id } })
    : 0;
  check('audit trail has the USER_CREATED entry', audit === 1);

  const again = await call('POST', '/api/auth/login', { email, password });
  check('the new customer can sign in with their password afterwards', again.status === 200);

  if (saved) await prisma.session.deleteMany({ where: { userId: saved.id } }); // tidy the smoke sessions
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
