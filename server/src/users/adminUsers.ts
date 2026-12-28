/**
 * ============================================================
 * FILE: server/src/users/adminUsers.ts
 * PURPOSE: What an administrator may do to other people's accounts: list them, create a staff account,
 *   change a staff role, deactivate or reactivate an account, and reset a password.
 * USED BY: server/src/routes/users.ts (every route there needs the "user:manage" permission).
 * HOW IT WORKS (plain English): 1) the list shows every account with its role, status, last sign-in and, for
 *   claims staff, how many open claims they hold. It never contains a password hash or a phone number
 *   2) a new account gets a random one-time password that is returned ONCE (only its scrambled form is stored)
 *   3) every change is made in one database transaction together with its audit entry, so nothing changes
 *   without a record 4) safety rules: nobody can act on their OWN account here (so an administrator cannot
 *   lock themselves out), the last active administrator can never be deactivated or demoted (the admin rows
 *   are locked while the rule is checked, so two administrators cannot remove each other at the same time),
 *   customers cannot be given a staff role and staff cannot become customers, and a claims officer or
 *   supervisor who still holds open claims cannot be moved to Administrator (administrators cannot work claims)
 *   5) deactivating, changing a role or resetting a password ends every sign-in of that person at once, so
 *   the change takes effect immediately. Claims held by a deactivated officer stay assigned to them until a
 *   supervisor reassigns them.
 * RELATED REQUIREMENT: Section 5.2 (user management); Section 5.4 (audit); Goal 4 (accountability)
 * ============================================================
 */

import {
  isStaffRole,
  OPEN_STATUSES,
  ROLE_LABELS,
  USER_LIST_LIMIT,
  type AdminUserRow,
  type AuthUser,
  type CreateUserInput,
  type Role,
  type TemporaryPasswordResponse,
  type UsersResponse,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { revokeAllSessionsForUser } from '../auth/sessions';
import { isUniqueViolation } from '../db/errors';
import { prisma, type Db } from '../db/prisma';
import type { Prisma } from '../generated/prisma/client';
import { AppError, conflict, notFound } from '../errors/AppError';
import { hashPassword } from '../security/password';
import { generateTemporaryPassword } from '../security/temporaryPassword';

// ------------------------------------------------------------
// SECTION 1: Reading accounts
// ------------------------------------------------------------
const ROW_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
  lastLoginAt: true,
  lockedUntil: true,
} as const;

type RowData = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: 'ACTIVE' | 'DEACTIVATED';
  createdAt: Date;
  lastLoginAt: Date | null;
  lockedUntil: Date | null;
};

/** Only claims officers and supervisors hold claims. */
const HOLDS_CLAIMS: readonly Role[] = ['CLAIMS_OFFICER', 'SUPERVISOR'];
const OPEN = [...OPEN_STATUSES];

function toRow(data: RowData, openClaims: number): AdminUserRow {
  return {
    id: data.id,
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email,
    role: data.role,
    status: data.status,
    createdAt: data.createdAt.toISOString(),
    lastLoginAt: data.lastLoginAt ? data.lastLoginAt.toISOString() : null,
    locked: data.lockedUntil !== null && data.lockedUntil > new Date(),
    openClaims: HOLDS_CLAIMS.includes(data.role) ? openClaims : null,
  };
}

/** How many open claims are assigned to one person. */
const openClaimsOf = (db: Db, userId: string): Promise<number> =>
  db.claim.count({ where: { assignedOfficerId: userId, status: { in: OPEN } } });

/** Loads one account as a list row (after a change, so the screen can update itself). */
async function loadRow(db: Db, id: string): Promise<AdminUserRow> {
  const data = await db.user.findUnique({ where: { id }, select: ROW_SELECT });
  if (!data) throw notFound('We could not find that account.');
  return toRow(data, await openClaimsOf(db, id));
}

/** Every account (up to the list limit), active ones first. */
export async function listUsers(): Promise<UsersResponse> {
  const [rows, total, loads] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ status: 'asc' }, { lastName: 'asc' }, { firstName: 'asc' }],
      take: USER_LIST_LIMIT,
      select: ROW_SELECT,
    }),
    prisma.user.count(),
    prisma.claim.groupBy({
      by: ['assignedOfficerId'],
      where: { assignedOfficerId: { not: null }, status: { in: OPEN } },
      _count: { _all: true },
    }),
  ]);

  const openByPerson = new Map<string, number>();
  for (const load of loads) {
    if (load.assignedOfficerId) openByPerson.set(load.assignedOfficerId, load._count._all);
  }
  return { users: rows.map((row) => toRow(row, openByPerson.get(row.id) ?? 0)), total };
}

// ------------------------------------------------------------
// SECTION 2: Safety rules shared by the changes below
// ------------------------------------------------------------
type Target = { id: string; firstName: string; lastName: string; role: Role; status: string };

const nameOf = (person: { firstName: string; lastName: string }): string =>
  `${person.firstName} ${person.lastName}`;

async function loadTarget(db: Db, id: string): Promise<Target> {
  const target = await db.user.findUnique({
    where: { id },
    select: { id: true, firstName: true, lastName: true, role: true, status: true },
  });
  if (!target) throw notFound('We could not find that account.');
  return target;
}

/** An administrator may not act on their own account here (they could lock themselves out). */
function refuseSelf(admin: AuthUser, target: Target, message: string): void {
  if (admin.id === target.id) throw conflict(message);
}

/**
 * Makes sure at least one OTHER administrator stays active. The active administrators' rows are locked first,
 * so two administrators who try to remove each other at the same moment are handled one after the other.
 */
async function requireAnotherActiveAdmin(
  db: Prisma.TransactionClient,
  target: Target,
): Promise<void> {
  if (target.role !== 'ADMIN' || target.status !== 'ACTIVE') return;
  await db.$queryRaw`SELECT "id" FROM "User" WHERE "role" = 'ADMIN' AND "status" = 'ACTIVE' FOR UPDATE`;
  const others = await db.user.count({
    where: { role: 'ADMIN', status: 'ACTIVE', id: { not: target.id } },
  });
  if (others === 0) throw conflict('There must always be at least one active administrator.');
}

// ------------------------------------------------------------
// SECTION 3: Create a staff account
// ------------------------------------------------------------
/** Takes the signed-in administrator and the checked input; returns the new row and the one-time password. */
export async function createStaffAccount(
  admin: AuthUser,
  input: CreateUserInput,
  requestId: string,
): Promise<TemporaryPasswordResponse> {
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword); // slow on purpose, so done BEFORE the transaction

  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          role: input.role,
          firstName: input.firstName,
          lastName: input.lastName,
          phone: input.phone,
        },
        select: ROW_SELECT,
      });
      await writeAudit(tx, {
        action: 'USER_CREATED',
        actor: actorFromUser(admin),
        entityType: 'User',
        entityId: created.id,
        after: { role: created.role },
        detail: `Created a ${ROLE_LABELS[created.role]} account for ${nameOf(created)} (request ${requestId})`,
      });
      return created;
    });
    return { user: toRow(user, 0), temporaryPassword };
  } catch (error) {
    if (isUniqueViolation(error)) {
      const message = 'An account with this email address already exists.';
      throw new AppError(409, 'CONFLICT', message, { email: [message] });
    }
    throw error;
  }
}

// ------------------------------------------------------------
// SECTION 4: Change a staff role
// ------------------------------------------------------------
/** Takes the administrator, the account and the new staff role; returns the updated row. */
export async function changeRole(
  admin: AuthUser,
  id: string,
  role: Role,
  requestId: string,
): Promise<AdminUserRow> {
  return prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, id);
    refuseSelf(admin, target, 'You cannot change your own role. Ask another administrator.');
    if (!isStaffRole(target.role) || !isStaffRole(role))
      throw conflict(
        'Customer accounts cannot be given a staff role, and staff cannot become customers.',
      );
    if (target.role === role)
      throw conflict(`${nameOf(target)} is already a ${ROLE_LABELS[role]}.`);

    if (target.role === 'ADMIN') await requireAnotherActiveAdmin(tx, target);
    if (HOLDS_CLAIMS.includes(target.role) && role === 'ADMIN') {
      const open = await openClaimsOf(tx, id);
      if (open > 0)
        throw conflict(
          `${nameOf(target)} still holds ${open} open claim${open === 1 ? '' : 's'}. Ask a supervisor to reassign them first, because administrators cannot work on claims.`,
        );
    }

    await tx.user.update({ where: { id }, data: { role } });
    await revokeAllSessionsForUser(tx, id); // they sign in again, on the right door, with the new role
    await writeAudit(tx, {
      action: 'USER_ROLE_CHANGED',
      actor: actorFromUser(admin),
      entityType: 'User',
      entityId: id,
      before: { role: target.role },
      after: { role },
      detail: `Changed the role of ${nameOf(target)} from ${ROLE_LABELS[target.role]} to ${ROLE_LABELS[role]}; their sign-ins were ended (request ${requestId})`,
    });
    return loadRow(tx, id);
  });
}

// ------------------------------------------------------------
// SECTION 5: Deactivate and reactivate
// ------------------------------------------------------------
/** Switches an account off: it can no longer sign in, and every current sign-in ends. Returns the row. */
export async function deactivateAccount(
  admin: AuthUser,
  id: string,
  requestId: string,
): Promise<AdminUserRow> {
  return prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, id);
    refuseSelf(admin, target, 'You cannot deactivate your own account. Ask another administrator.');
    if (target.status !== 'ACTIVE') throw conflict(`${nameOf(target)} is already deactivated.`);
    await requireAnotherActiveAdmin(tx, target);

    const open = HOLDS_CLAIMS.includes(target.role) ? await openClaimsOf(tx, id) : 0;
    await tx.user.update({ where: { id }, data: { status: 'DEACTIVATED' } });
    await revokeAllSessionsForUser(tx, id);
    await writeAudit(tx, {
      action: 'USER_DEACTIVATED',
      actor: actorFromUser(admin),
      entityType: 'User',
      entityId: id,
      before: { status: 'ACTIVE' },
      after: { status: 'DEACTIVATED' },
      detail: `Deactivated ${ROLE_LABELS[target.role]} ${nameOf(target)}; their sign-ins were ended${open > 0 ? `; ${open} open claim(s) stay assigned until reassigned` : ''} (request ${requestId})`,
    });
    return loadRow(tx, id);
  });
}

/** Switches an account back on (and clears any lock from wrong passwords). Returns the row. */
export async function reactivateAccount(
  admin: AuthUser,
  id: string,
  requestId: string,
): Promise<AdminUserRow> {
  return prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, id);
    if (target.status === 'ACTIVE') throw conflict(`${nameOf(target)} is already active.`);

    await tx.user.update({
      where: { id },
      data: { status: 'ACTIVE', failedLoginCount: 0, lockedUntil: null },
    });
    await writeAudit(tx, {
      action: 'USER_REACTIVATED',
      actor: actorFromUser(admin),
      entityType: 'User',
      entityId: id,
      before: { status: 'DEACTIVATED' },
      after: { status: 'ACTIVE' },
      detail: `Reactivated ${ROLE_LABELS[target.role]} ${nameOf(target)} (request ${requestId})`,
    });
    return loadRow(tx, id);
  });
}

// ------------------------------------------------------------
// SECTION 6: Reset a password
// ------------------------------------------------------------
/** Gives an account a new random password (shown once), clears any lock and ends its sign-ins. */
export async function resetPassword(
  admin: AuthUser,
  id: string,
  requestId: string,
): Promise<TemporaryPasswordResponse> {
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword); // before the transaction: it is slow on purpose

  const user = await prisma.$transaction(async (tx) => {
    const target = await loadTarget(tx, id);
    refuseSelf(admin, target, 'To change your own password, use My profile.');
    if (target.status !== 'ACTIVE')
      throw conflict(`${nameOf(target)} is deactivated. Reactivate the account first.`);

    await tx.user.update({
      where: { id },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    });
    await revokeAllSessionsForUser(tx, id);
    await writeAudit(tx, {
      action: 'USER_PASSWORD_RESET',
      actor: actorFromUser(admin),
      entityType: 'User',
      entityId: id,
      detail: `Reset the password of ${ROLE_LABELS[target.role]} ${nameOf(target)}; their sign-ins were ended (request ${requestId})`,
    });
    return loadRow(tx, id);
  });
  return { user, temporaryPassword };
}
