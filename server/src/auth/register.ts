/**
 * ============================================================
 * FILE: server/src/auth/register.ts
 * PURPOSE: Creates a new CUSTOMER account and signs the person in.
 * USED BY: server/src/routes/auth.ts (POST /api/auth/register).
 * HOW IT WORKS (plain English): 1) refuses an email that already has an account 2) hashes the
 *   password with Argon2id 3) in ONE transaction: creates the user (role fixed to CUSTOMER),
 *   records consent with its time and version, ends any old session, starts a new one, and
 *   writes the audit entry 4) returns the same thing as login.
 * RELATED REQUIREMENT: Section 5.1 (registration, Argon2id); Act 843 (consent); Section 5.4 (audit)
 * ============================================================
 */

import { PRIVACY_NOTICE_VERSION, type RegisterInput } from '@claimtrack/shared';
import { writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { AppError } from '../errors/AppError';
import { hashPassword } from '../security/password';
import type { LoginResult } from './login';
import { createSession, revokeSessionByToken } from './sessions';

// ------------------------------------------------------------
// SECTION 1: Helpers
// ------------------------------------------------------------
const EMAIL_TAKEN = 'An account with this email already exists. Try signing in instead.';
const emailTaken = (): AppError =>
  new AppError(409, 'CONFLICT', EMAIL_TAKEN, { email: [EMAIL_TAKEN] });

/** True if the database refused a duplicate (two people registering the same email at once). */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  );
}

// ------------------------------------------------------------
// SECTION 2: Register a customer
// ------------------------------------------------------------
/** Takes the checked registration input; returns the new session, or throws an AppError (409 if the email is taken). */
export async function registerCustomer(
  input: RegisterInput,
  context: { requestId: string; previousToken?: string },
): Promise<LoginResult> {
  const { requestId, previousToken } = context;

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) throw emailTaken();

  const passwordHash = await hashPassword(input.password); // slow on purpose, so done BEFORE the transaction
  const now = new Date();

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          role: 'CUSTOMER', // fixed here, never taken from the request
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
          lastLoginAt: now,
          customerProfile: {
            create: { consentAcceptedAt: now, consentVersion: PRIVACY_NOTICE_VERSION },
          },
        },
        select: { id: true, email: true, firstName: true, lastName: true, role: true },
      });

      if (previousToken) await revokeSessionByToken(tx, previousToken);
      const session = await createSession(tx, user.id);

      await writeAudit(tx, {
        action: 'USER_CREATED',
        actor: { id: user.id, role: user.role, label: `${user.firstName} ${user.lastName}` },
        entityType: 'User',
        entityId: user.id,
        after: { role: user.role },
        detail: `Customer self-registration; privacy notice ${PRIVACY_NOTICE_VERSION} accepted (request ${requestId})`,
      });

      return {
        user,
        token: session.token,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw emailTaken();
    throw error;
  }
}
