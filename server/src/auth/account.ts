/**
 * ============================================================
 * FILE: server/src/auth/account.ts
 * PURPOSE: What a signed-in person may do with their OWN account: read their profile, change their name and
 *   phone number, and change their password.
 * USED BY: server/src/routes/auth.ts (GET and PUT /api/auth/profile, POST /api/auth/password).
 * HOW IT WORKS (plain English): 1) loadProfile reads the person's own details (never anyone else's, and never the
 *   password hash); customers also get the time and version of the privacy notice they accepted 2) updateProfile
 *   changes the name and phone, keeps a customer's phone number mandatory, and writes an audit entry that lists
 *   WHICH fields changed but not their values (less personal data in the log) 3) changePassword first checks
 *   the CURRENT password. A wrong one is counted like a wrong sign-in (5 in a row lock the account for 15 minutes),
 *   because someone sitting at an unlocked screen must not be able to guess the password here. On success the new
 *   password is hashed with Argon2id, every OTHER sign-in of that person is ended (the one in use stays), and the
 *   change is audited. The email and the role cannot be changed here.
 * RELATED REQUIREMENT: Section 5.1 (passwords, sessions, lockout); Section 5.4 (audit); Act 843 (correcting your details)
 * ============================================================
 */

import type { AuthUser, ChangePasswordInput, ProfileData, ProfileInput } from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { AppError, notFound } from '../errors/AppError';
import { hashPassword, verifyPassword } from '../security/password';
import { LOCKOUT_RULES } from './login';
import { revokeOtherSessions } from './sessions';

const FIELD_MESSAGE = 'Please check the highlighted fields.';

// ------------------------------------------------------------
// SECTION 1: Read the profile
// ------------------------------------------------------------
/** Takes the signed-in person's id; returns their own details. */
export async function loadProfile(userId: string): Promise<ProfileData> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      phone: true,
      customerProfile: { select: { consentAcceptedAt: true, consentVersion: true } },
    },
  });
  if (!row) throw notFound('We could not find your account.');

  const consent = row.customerProfile
    ? {
        acceptedAt: row.customerProfile.consentAcceptedAt.toISOString(),
        version: row.customerProfile.consentVersion,
      }
    : null;
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    role: row.role,
    phone: row.phone,
    consent,
  };
}

// ------------------------------------------------------------
// SECTION 2: Change name and phone
// ------------------------------------------------------------
/** Takes the signed-in person and the checked input; returns their updated sign-in details. */
export async function updateProfile(
  user: AuthUser,
  input: ProfileInput,
  requestId: string,
): Promise<AuthUser> {
  // Customers registered with a phone number and must keep one (staff may have none).
  if (user.role === 'CUSTOMER' && input.phone === null) {
    throw new AppError(400, 'VALIDATION_ERROR', FIELD_MESSAGE, {
      phone: ['Enter your phone number.'],
    });
  }

  return prisma.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { firstName: true, lastName: true, phone: true },
    });

    const changed: string[] = [];
    if (before.firstName !== input.firstName || before.lastName !== input.lastName)
      changed.push('name');
    if (before.phone !== input.phone) changed.push('phone');

    const updated = await tx.user.update({
      where: { id: user.id },
      data: { firstName: input.firstName, lastName: input.lastName, phone: input.phone },
      select: { id: true, email: true, firstName: true, lastName: true, role: true },
    });

    // Nothing changed: no audit entry (there is nothing to account for).
    if (changed.length > 0) {
      await writeAudit(tx, {
        action: 'PROFILE_UPDATED',
        actor: actorFromUser(user),
        entityType: 'User',
        entityId: user.id,
        detail: `Changed: ${changed.join(', ')} (request ${requestId})`,
      });
    }
    return updated;
  });
}

// ------------------------------------------------------------
// SECTION 3: Change the password
// ------------------------------------------------------------
/**
 * Takes the signed-in person, the session they are using, and the checked input. Returns nothing when the
 * password was changed; throws an AppError (400 for a wrong current password, 423 when locked) otherwise.
 */
export async function changePassword(
  user: AuthUser,
  sessionId: string,
  input: ChangePasswordInput,
  requestId: string,
): Promise<void> {
  const row = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true, lockedUntil: true },
  });

  const now = new Date();
  if (row.lockedUntil && row.lockedUntil > now) {
    const minutes = Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 60_000);
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `This account is locked for another ${minutes} minute(s) after too many failed attempts.`,
    );
  }

  // A wrong CURRENT password: count it, lock after too many, record it, and refuse.
  if (!(await verifyPassword(row.passwordHash, input.currentPassword))) {
    const locked = await prisma.$transaction(async (tx) => {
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
        action: 'PASSWORD_CHANGE_FAILED',
        actor: actorFromUser(user),
        entityType: 'User',
        entityId: user.id,
        detail: `Wrong current password${locking ? '; account now locked' : ''} (request ${requestId})`,
      });
      return locking;
    });

    if (locked) {
      throw new AppError(
        423,
        'ACCOUNT_LOCKED',
        `Too many failed attempts. This account is now locked for ${LOCKOUT_RULES.lockMinutes} minutes.`,
      );
    }
    throw new AppError(400, 'VALIDATION_ERROR', FIELD_MESSAGE, {
      currentPassword: ['That is not your current password.'],
    });
  }

  const passwordHash = await hashPassword(input.newPassword); // slow on purpose, so done BEFORE the transaction
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    });
    const ended = await revokeOtherSessions(tx, user.id, sessionId);
    await writeAudit(tx, {
      action: 'PASSWORD_CHANGED',
      actor: actorFromUser(user),
      entityType: 'User',
      entityId: user.id,
      detail: `Password changed; ${ended} other sign-in(s) ended (request ${requestId})`,
    });
  });
}
