/**
 * ============================================================
 * FILE: server/src/scripts/auditSmoke.ts
 * PURPOSE: A temporary live check of the audit viewer and of the audit log's tamper resistance.
 * USED BY: you, by hand, while "npm run dev" is running in another window.
 * HOW IT WORKS (plain English): signs in as different demo users, checks who may read the log,
 *   tries the filters and paging, and then tries to edit and delete an entry directly from the
 *   application's own database connection. The database must refuse.
 * RELATED REQUIREMENT: Section 5.4 (audit trail); Goal 4 (accountability)
 * ============================================================
 */

import { env } from '../config/env';
import { prisma } from '../db/prisma';

const BASE = `http://localhost:${env.PORT}`;
const PASSWORD = 'ClaimTrack#2026'; // the synthetic demo password from the seed (not a real secret)

type Json = Record<string, unknown>;
type Reply = { status: number; text: string; json: Json | null };

function check(label: string, ok: boolean): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) process.exitCode = 1;
}

/** Reads the reply text as JSON; returns null if it is empty or not JSON. */
function parseJson(text: string): Json | null {
  try {
    return text ? (JSON.parse(text) as Json) : null;
  } catch {
    return null;
  }
}

async function signIn(email: string): Promise<string> {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const line = response.headers.getSetCookie().find((c) => c.startsWith('ct_session=')) ?? '';
  if (response.status !== 200 || !line)
    throw new Error(`Could not sign in as ${email} (status ${response.status}).`);
  return line.split(';')[0] ?? '';
}

async function get(path: string, cookie?: string): Promise<Reply> {
  const response = await fetch(`${BASE}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
  const text = await response.text();
  return { status: response.status, text, json: parseJson(text) };
}

const entriesOf = (r: Reply): Json[] => (r.json?.entries as Json[] | undefined) ?? [];
const idsOf = (r: Reply): number[] => entriesOf(r).map((e) => Number(e.id));

async function main(): Promise<void> {
  const [customer, officer, supervisor, admin] = await Promise.all([
    signIn('kojo.appiah@claimtrack.demo'),
    signIn('kofi.asante@claimtrack.demo'),
    signIn('kwame.boateng@claimtrack.demo'),
    signIn('efua.owusu@claimtrack.demo'),
  ]);

  // ---- Who may read the log ----
  check('not signed in: 401', (await get('/api/audit')).status === 401);
  check('customer: 403', (await get('/api/audit', customer)).status === 403);
  check('officer: 403', (await get('/api/audit', officer)).status === 403);

  const latest = await prisma.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
  const asSupervisor = await get('/api/audit', supervisor);
  const ids = idsOf(asSupervisor);
  check(
    'supervisor: 200, newest first, starting at the latest entry',
    asSupervisor.status === 200 &&
      ids.length > 0 &&
      ids[0] === latest?.id &&
      ids.every((id, i) => i === 0 || (ids[i - 1] ?? 0) > id),
  );
  check('administrator: 200', (await get('/api/audit', admin)).status === 200);

  // ---- Filters and paging ----
  const failed = entriesOf(await get('/api/audit?action=LOGIN_FAILED&limit=100', supervisor));
  check(
    'filter by action returns only that action',
    failed.length > 0 && failed.every((e) => e.action === 'LOGIN_FAILED'),
  );

  const page1 = await get('/api/audit?limit=5', supervisor);
  const cursor = page1.json?.nextCursor;
  const page2 = await get(`/api/audit?limit=5&cursor=${String(cursor)}`, supervisor);
  const firstPage = idsOf(page1);
  const secondPage = idsOf(page2);
  check(
    'paging: the second page continues after the first with no overlap',
    firstPage.length === 5 &&
      typeof cursor === 'number' &&
      secondPage.length > 0 &&
      secondPage.every((id) => id < Math.min(...firstPage)),
  );

  const future = await get('/api/audit?from=2099-01-01', supervisor);
  check(
    'date filter: nothing is dated in the year 2099',
    future.status === 200 && entriesOf(future).length === 0,
  );

  // ---- Bad input and leaks ----
  const badAction = await get('/api/audit?action=DELETE_EVERYTHING', supervisor);
  const badLimit = await get('/api/audit?limit=1000', supervisor);
  check(
    'unknown action and oversized page are refused with 400',
    badAction.status === 400 && badLimit.status === 400,
  );
  check(
    'the log never contains passwords, hashes or tokens',
    !/argon2|passwordHash|csrf|ct_session/i.test(asSupervisor.text),
  );

  // ---- Tampering from inside the application ----
  const target = await prisma.auditLog.findFirst({ select: { id: true } });
  if (!target) throw new Error('The audit log is empty.');
  const editBlocked = await prisma.auditLog
    .updateMany({ where: { id: target.id }, data: { detail: 'tampered' } })
    .then(
      () => false,
      () => true,
    );
  const deleteBlocked = await prisma.auditLog.deleteMany({ where: { id: target.id } }).then(
    () => false,
    () => true,
  );
  check('the application itself cannot EDIT an audit entry (the database refuses)', editBlocked);
  check(
    'the application itself cannot DELETE an audit entry (the database refuses)',
    deleteBlocked,
  );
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
