/**
 * ============================================================
 * FILE: server/src/scripts/permissionSmoke.ts
 * PURPOSE: A temporary live check of role and ownership rules against the seeded data.
 * USED BY: you, by hand, while "npm run dev" is running in another window.
 * HOW IT WORKS (plain English): signs in as four different demo users over real HTTP and checks
 *   what each can and cannot see, comparing the answers with the database. It adds a few
 *   PERMISSION_DENIED entries to the permanent audit log (clean slate: "npm run db:reset").
 * RELATED REQUIREMENT: Section 5.2 (role and ownership checks); Section 9 (permission tests)
 * ============================================================
 */

import { env } from '../config/env';
import { prisma } from '../db/prisma';

const BASE = `http://localhost:${env.PORT}`;
const PASSWORD = 'ClaimTrack#2026'; // the synthetic demo password from the seed (not a real secret)
const CUSTOMER = 'kojo.appiah@claimtrack.demo';
const OFFICER = 'kofi.asante@claimtrack.demo';
const SUPERVISOR = 'kwame.boateng@claimtrack.demo';
const ADMIN = 'efua.owusu@claimtrack.demo';

type Json = Record<string, unknown>;
type Reply = { status: number; json: Json | null };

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

/** Signs in over HTTP and returns the cookie to send afterwards. */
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
  return { status: response.status, json: parseJson(await response.text()) };
}

const claimsOf = (r: Reply): Json[] => (r.json?.claims as Json[] | undefined) ?? [];
const claimOf = (r: Reply): Json | undefined => r.json?.claim as Json | undefined;
const errorCode = (r: Reply): string | undefined =>
  (r.json?.error as { code?: string } | undefined)?.code;

async function main(): Promise<void> {
  const startedAt = new Date();

  // ---- Facts from the database to compare against ----
  const kojo = await prisma.user.findUnique({ where: { email: CUSTOMER } });
  if (!kojo) throw new Error('Demo customer not found. Did the seed run?');
  const kojoIds = new Set(
    (await prisma.claim.findMany({ where: { customerId: kojo.id }, select: { id: true } })).map(
      (c) => c.id,
    ),
  );
  const kojoOwn = await prisma.claim.findFirst({
    where: { customerId: kojo.id, status: { not: 'DRAFT' } },
    select: { id: true },
  });
  const notKojos = await prisma.claim.findFirst({
    where: { customerId: { not: kojo.id }, status: { not: 'DRAFT' } },
    select: { id: true },
  });
  const aDraft = await prisma.claim.findFirst({ where: { status: 'DRAFT' }, select: { id: true } });
  const nonDraftCount = await prisma.claim.count({ where: { status: { not: 'DRAFT' } } });
  if (!kojoOwn || !notKojos || !aDraft) throw new Error('Expected seeded claims were not found.');
  const visibleEvents = await prisma.claimEvent.count({
    where: { claimId: kojoOwn.id, visibleToCustomer: true },
  });

  const [customerCookie, officerCookie, supervisorCookie, adminCookie] = await Promise.all([
    signIn(CUSTOMER),
    signIn(OFFICER),
    signIn(SUPERVISOR),
    signIn(ADMIN),
  ]);

  // ---- Not signed in ----
  check('not signed in: 401', (await get('/api/claims')).status === 401);

  // ---- The customer ----
  const list = claimsOf(await get('/api/claims', customerCookie));
  check(
    'customer sees exactly their own claims',
    list.length === kojoIds.size && list.every((c) => kojoIds.has(String(c.id))),
  );
  check(
    'customer list hides internal fields (priority, officer, owner id)',
    list.every((c) => !('priority' in c) && !('assignedOfficerId' in c) && !('customerId' in c)),
  );

  const theirs = await get(`/api/claims/${notKojos.id}`, customerCookie);
  check(
    "customer opening someone else's claim: 404 (not 403)",
    theirs.status === 404 && errorCode(theirs) === 'NOT_FOUND',
  );
  const loggedTry = await prisma.auditLog.count({
    where: { action: 'PERMISSION_DENIED', claimId: notKojos.id, createdAt: { gte: startedAt } },
  });
  check('...and the attempt was written to the audit log', loggedTry >= 1);

  const own = await get(`/api/claims/${kojoOwn.id}`, customerCookie);
  const ownClaim = claimOf(own);
  const ownEvents = (ownClaim?.events as Json[] | undefined) ?? [];
  check(
    'customer opening their own claim: 200, only customer-visible timeline entries, no internal notes',
    own.status === 200 &&
      ownEvents.length === visibleEvents &&
      !('internalNotes' in (ownClaim ?? {})) &&
      !('priority' in (ownClaim ?? {})),
  );

  // ---- The officer ----
  const officerList = claimsOf(await get('/api/claims', officerCookie));
  check(
    'officer sees every submitted claim and no drafts',
    officerList.length === Math.min(nonDraftCount, 200) &&
      officerList.every((c) => c.status !== 'DRAFT'),
  );
  const officerOpen = claimOf(await get(`/api/claims/${notKojos.id}`, officerCookie));
  check(
    'officer can open any submitted claim and sees internal fields',
    !!officerOpen && 'priority' in officerOpen,
  );
  check(
    "officer opening a customer's draft: 404",
    (await get(`/api/claims/${aDraft.id}`, officerCookie)).status === 404,
  );

  // ---- The administrator: no claim powers at all ----
  const adminTry = await get('/api/claims', adminCookie);
  check(
    'administrator asking for claims: 403 FORBIDDEN',
    adminTry.status === 403 && errorCode(adminTry) === 'FORBIDDEN',
  );
  const adminLogged = await prisma.auditLog.count({
    where: { action: 'PERMISSION_DENIED', actorRole: 'ADMIN', createdAt: { gte: startedAt } },
  });
  check('...and the refusal was written to the audit log', adminLogged >= 1);

  // ---- The supervisor, and bad input ----
  check(
    'supervisor can list claims: 200',
    (await get('/api/claims', supervisorCookie)).status === 200,
  );
  const badId = await get('/api/claims/not-a-real-id', officerCookie);
  check(
    'a malformed claim id: 400 VALIDATION_ERROR',
    badId.status === 400 && errorCode(badId) === 'VALIDATION_ERROR',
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
