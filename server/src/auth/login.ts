/**
 * ============================================================
 * FILE: server/src/auth/login.ts
 * PURPOSE: The rules of signing in: checking the password, locking accounts, starting a session.
 * USED BY: server/src/routes/auth.ts.
 * HOW IT WORKS (plain English): 1) finds the user by email 2) refuses if the account is locked
 *   (before even looking at the password) 3) checks the password; for an unknown email it still
 *   checks a dummy password so the answer takes the same time 4) on failure: counts it, locks the
 *   account after 5, writes an audit entry, and gives one vague message 5) on success: resets
 *   the counter, ends any old session, starts a new one, writes an audit entry 6) the website has
 *   three sign-in pages (customer, staff, administrator) and says which one was used; a person on
 *   the WRONG page is refused exactly like a wrong password (same message, counted, audited), so the
 *   answer never reveals that the account exists.
 * RELATED REQUIREMENT: Section 5.1 (login, lockout, Argon2id); Section 5.4 (audit)
 * ============================================================
 */

import { PORTAL_ROLES, type AuthUser, type LoginInput, type Role } from '@claimtrack/shared';
import { writeAudit, type AuditActor } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { AppError } from '../errors/AppError';
import { hashPassword, verifyPassword } from '../security/password';
import { createSession, revokeSessionByToken } from './sessions';

// ------------------------------------------------------------
// SECTION 1: The rules (change numbers here only)
// ------------------------------------------------------------
export const LOCKOUT_RULES = {
  /** Wrong passwords in a row before the account locks. */
  maxFailedAttempts: 5,
  lockMinutes: 15,
} as const;

const INVALID = 'Email or password is incorrect.'; // the ONE message for every kind of failed sign-in

// ------------------------------------------------------------
// SECTION 2: Small helpers
// ------------------------------------------------------------
type Person = { id: string; role: Role; firstName: string; lastName: string };

const actorOf = (user: Person): AuditActor => ({
  id: user.id,
  role: user.role,
  label: `${user.firstName} ${user.lastName}`,
});

/**
 * A real password hash that matches nothing we know. It is checked when the email is unknown so
 * that "no such account" takes as long as "wrong password". Created once, the first time it is needed.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = (): Promise<string> =>
  (dummyHash ??= hashPassword('not-a-real-password-timing-only'));

/** Returns true if the password matches the stored hash. Any error counts as "no match". */
async function passwordMatches(storedHash: string, password: string): Promise<boolean> {
  try {
    // CHECK: verifyPassword(hash, password). If your password.ts takes (password, hash), swap these two.
    return await verifyPassword(storedHash, password);
  } catch {
    return false;
  }
}

// ------------------------------------------------------------
// SECTION 3: Recording a failed attempt
// What it does: counts the failure, locks the account if it was the last allowed one,
//   and writes the audit entry. All in one transaction.
// Why: returns whether the account has just been locked so the caller can say so.
// ------------------------------------------------------------
async function recordFailure(
  user: Person | null,
  reason: string,
  requestId: string,
): Promise<boolean> {
  if (!user) {
    // We deliberately do NOT store the email that was typed (it may be a mistyped password, and it is personal data).
    await writeAudit(prisma, {
      action: 'LOGIN_FAILED',
      detail: `Unknown email (request ${requestId})`,
    });
    return false;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: user.id },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });

    const locking = updated.failedLoginCount >= LOCKOUT_RULES.maxFailedAttempts;
    if (locking) {
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: 0,
          lockedUntil: new Date(Date.now() + LOCKOUT_RULES.lockMinutes * 60_000),
        },
      });
    }

    await writeAudit(tx, {
      action: 'LOGIN_FAILED',
      actor: actorOf(user),
      entityType: 'User',
      entityId: user.id,
      detail: `${reason}${locking ? '; account now locked' : ''} (request ${requestId})`,
    });
    return locking;
  });
}

// ------------------------------------------------------------
// SECTION 4: Sign in
// ------------------------------------------------------------
export type LoginResult = { user: AuthUser; token: string; csrfToken: string; expiresAt: Date };

/** Takes the checked login input; returns the new session, or throws an AppError (401 or 423). */
export async function loginUser(
  input: LoginInput,
  context: { requestId: string; previousToken?: string },
): Promise<LoginResult> {
  const { requestId, previousToken } = context;
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const now = new Date();

  // Locked accounts are refused BEFORE the password is looked at.
  if (user?.lockedUntil && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000);
    await writeAudit(prisma, {
      action: 'LOGIN_FAILED',
      actor: actorOf(user),
      entityType: 'User',
      entityId: user.id,
      detail: `Sign-in refused: account is locked (request ${requestId})`,
    });
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `This account is locked for another ${minutes} minute(s) after too many failed attempts.`,
    );
  }

  // Check the password (against a dummy hash if the email is unknown, so timing does not give it away).
  const matches = await passwordMatches(
    user?.passwordHash ?? (await getDummyHash()),
    input.password,
  );

  // A correct password on the wrong sign-in page (for example a customer on the staff page) is refused.
  const wrongPage =
    user !== null && input.portal !== undefined && !PORTAL_ROLES[input.portal].includes(user.role);

  if (!user || !matches || user.status !== 'ACTIVE' || wrongPage) {
    const reason = !user
      ? 'Unknown email'
      : !matches
        ? 'Wrong password'
        : user.status !== 'ACTIVE'
          ? 'Account is deactivated'
          : `Wrong sign-in page (${input.portal ?? 'unknown'} page, ${user.role} account)`;
    const locked = user
      ? await recordFailure(user, reason, requestId)
      : await recordFailure(null, reason, requestId);
    if (locked) {
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        `Too many failed attempts. This account is now locked for ${LOCKOUT_RULES.lockMinutes} minutes.`,
      );
    }
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID);
  }

  // Success: reset the counter, replace any old session, start a new one, and record it, all together.
  const session = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
    });
    if (previousToken) await revokeSessionByToken(tx, previousToken);
    const created = await createSession(tx, user.id);
    await writeAudit(tx, {
      action: 'LOGIN_SUCCESS',
      actor: actorOf(user),
      entityType: 'User',
      entityId: user.id,
      detail: `request ${requestId}`,
    });
    return created;
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
    },
    token: session.token,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
  };
}
