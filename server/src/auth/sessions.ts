/**
 * ============================================================
 * FILE: server/src/auth/sessions.ts
 * PURPOSE: Creating, checking and ending login sessions.
 * USED BY: the session middleware now; login and logout routes in Step 4.
 * HOW IT WORKS (plain English): 1) createSession saves a row whose id is the HASH of a random
 *   ticket, and returns the real ticket once 2) findValidSession checks the ticket is known,
 *   not too old, not idle for too long, and that the user is still active 3) ending a session
 *   simply deletes its row. Each session also carries a CSRF token (used in Step 3).
 *   Every function takes a "Db" so it can join a transaction.
 * RELATED REQUIREMENT: Section 5.1 (sessions: timeouts, revocation); Goal 4 (accountability)
 * ============================================================
 */

import type { Role } from '@claimtrack/shared';
import type { Db } from '../db/prisma';
import { generateSessionToken, hashSessionToken } from '../security/sessionToken';

// ------------------------------------------------------------
// SECTION 1: The rules (change numbers here only)
// ------------------------------------------------------------
export const SESSION_RULES = {
  /** Logged out after this long with no activity. */
  idleMs: 45 * 60 * 1000,
  /** Logged out this long after login, no matter what. */
  absoluteMs: 8 * 60 * 60 * 1000,
  /** "Last seen" is refreshed at most this often, to avoid a database write on every request. */
  touchIntervalMs: 60 * 1000,
} as const;

// ------------------------------------------------------------
// SECTION 2: Types
// ------------------------------------------------------------
/** Who is logged in, as seen by the rest of the server. */
export type AuthContext = {
  sessionId: string;
  /** The CSRF token belonging to this session (checked in Step 3). */
  csrfToken: string;
  user: { id: string; email: string; firstName: string; lastName: string; role: Role };
};

// ------------------------------------------------------------
// SECTION 3: Create a session (at login)
// ------------------------------------------------------------
/** Takes a user id; returns the ticket for the cookie, the CSRF token, and the absolute expiry. */
export async function createSession(
  db: Db,
  userId: string,
): Promise<{ token: string; csrfToken: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const csrfToken = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_RULES.absoluteMs);

  // The row's id is the HASH of the ticket, so a database leak does not leak usable tickets.
  await db.session.create({
    data: { id: hashSessionToken(token), userId, csrfToken, lastSeenAt: now, expiresAt },
  });

  return { token, csrfToken, expiresAt };
}

// ------------------------------------------------------------
// SECTION 4: Check a session (on every request that has a cookie)
// ------------------------------------------------------------
/** Takes a ticket from a cookie; returns who it belongs to, or null if it is not valid. */
export async function findValidSession(db: Db, token: string): Promise<AuthContext | null> {
  const sessionId = hashSessionToken(token);
  const session = await db.session.findUnique({
    where: { id: sessionId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
        },
      },
    },
  });
  if (!session) return null;

  const now = Date.now();
  const pastAbsoluteLimit = session.expiresAt.getTime() <= now;
  const idleTooLong = now - session.lastSeenAt.getTime() > SESSION_RULES.idleMs;

  // A dead session is deleted when found, so the table does not fill with rubbish.
  if (pastAbsoluteLimit || idleTooLong) {
    await db.session.deleteMany({ where: { id: sessionId } });
    return null;
  }
  if (session.user.status !== 'ACTIVE') return null;

  // Sliding idle window: note that the user is still active (at most once a minute).
  if (now - session.lastSeenAt.getTime() > SESSION_RULES.touchIntervalMs) {
    await db.session.update({ where: { id: sessionId }, data: { lastSeenAt: new Date(now) } });
  }

  const { id, email, firstName, lastName, role } = session.user;
  return {
    sessionId,
    csrfToken: session.csrfToken,
    user: { id, email, firstName, lastName, role },
  };
}

// ------------------------------------------------------------
// SECTION 5: End sessions
// ------------------------------------------------------------
/** Ends the one session that owns this ticket (logout). */
export async function revokeSessionByToken(db: Db, token: string): Promise<void> {
  await db.session.deleteMany({ where: { id: hashSessionToken(token) } });
}

/** Ends every session of a user (used when an account is deactivated or a password changes). */
export async function revokeAllSessionsForUser(db: Db, userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}

/** Ends every session of a user EXCEPT the one they are using now (used when they change their password). */
export async function revokeOtherSessions(
  db: Db,
  userId: string,
  keepSessionId: string,
): Promise<number> {
  const result = await db.session.deleteMany({ where: { userId, id: { not: keepSessionId } } });
  return result.count;
}

/** Deletes all sessions that are expired or idle. Returns how many were removed. */
export async function purgeExpiredSessions(db: Db): Promise<number> {
  const result = await db.session.deleteMany({
    where: {
      OR: [
        { expiresAt: { lte: new Date() } },
        { lastSeenAt: { lt: new Date(Date.now() - SESSION_RULES.idleMs) } },
      ],
    },
  });
  return result.count;
}
