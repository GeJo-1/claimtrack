/**
 * ============================================================
 * FILE: server/src/scripts/sessionSmoke.ts
 * PURPOSE: A temporary check that sessions behave correctly against the real database.
 * USED BY: you, by hand: "npx tsx server/src/scripts/sessionSmoke.ts". Delete before hand-over,
 *   or keep as a developer tool. Real automated tests come in Stage 7.
 * HOW IT WORKS (plain English): creates sessions for a demo user, tries to break them
 *   (tampering, logging out, idling, expiring), prints PASS or FAIL for each, then cleans up.
 *   It deletes ALL sessions of that demo user, which is safe while nobody is logged in.
 * RELATED REQUIREMENT: Section 5.1 (sessions)
 * ============================================================
 */

import {
  createSession,
  findValidSession,
  purgeExpiredSessions,
  revokeSessionByToken,
} from '../auth/sessions';
import { prisma } from '../db/prisma';

const HOUR = 3_600_000;

function check(label: string, ok: boolean): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) process.exitCode = 1;
}

async function main(): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: 'kojo.appiah@claimtrack.demo' } });
  if (!user) throw new Error('Demo user not found. Did the seed run?');
  await prisma.session.deleteMany({ where: { userId: user.id } }); // start clean

  // 1. A fresh session works, carries its CSRF token, and the database never holds the real ticket.
  const first = await createSession(prisma, user.id);
  const found = await findValidSession(prisma, first.token);
  check('a fresh session is accepted', found?.user.email === user.email);
  check(
    'the session carries its CSRF token',
    found?.csrfToken === first.csrfToken && first.csrfToken.length > 20,
  );
  check(
    'a tampered ticket is rejected',
    (await findValidSession(prisma, `${first.token}x`)) === null,
  );
  check(
    'the database stores a hash, not the ticket',
    (await prisma.session.findUnique({ where: { id: first.token } })) === null,
  );

  // 2. Logging out ends it immediately.
  await revokeSessionByToken(prisma, first.token);
  check('a logged-out session is rejected', (await findValidSession(prisma, first.token)) === null);

  // 3. Idle too long (45 min limit): pretend the last activity was 2 hours ago.
  const idle = await createSession(prisma, user.id);
  await prisma.session.updateMany({
    where: { userId: user.id },
    data: { lastSeenAt: new Date(Date.now() - 2 * HOUR) },
  });
  check('an idle session is rejected', (await findValidSession(prisma, idle.token)) === null);

  // 4. Past the 8-hour absolute limit, even though it was active a moment ago.
  const old = await createSession(prisma, user.id);
  await prisma.session.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - HOUR) },
  });
  check('an expired session is rejected', (await findValidSession(prisma, old.token)) === null);

  // 5. The clean-up job removes dead sessions it has not met yet.
  await createSession(prisma, user.id);
  await prisma.session.updateMany({
    where: { userId: user.id },
    data: { expiresAt: new Date(Date.now() - HOUR) },
  });
  await purgeExpiredSessions(prisma);
  check(
    'the clean-up removes expired sessions',
    (await prisma.session.count({ where: { userId: user.id } })) === 0,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
