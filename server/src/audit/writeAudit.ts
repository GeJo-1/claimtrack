/**
 * ============================================================
 * FILE: server/src/audit/writeAudit.ts
 * PURPOSE: The ONE way the server records an audit entry.
 * USED BY: login, logout now; every claim change in later steps.
 * HOW IT WORKS (plain English): 1) takes a description of what happened and who did it
 *   2) saves one row in the audit log. It takes a "Db" so it can run INSIDE the same
 *   all-or-nothing transaction as the change it describes: if the change fails, the audit
 *   entry is not left behind, and a change can never succeed without its entry.
 *   The audit table is append-only at database level, so entries can never be edited.
 * RELATED REQUIREMENT: Section 5.4 (audit trail); Goal 4 (accountability)
 * ============================================================
 */

import type { AuditAction, AuthUser, Role } from '@claimtrack/shared';
import type { Db } from '../db/prisma';
import type { Prisma } from '../generated/prisma/client';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
/** Who did it. The label is a snapshot, so the entry stays readable even if the user is later renamed. */
export type AuditActor = { id: string; role: Role; label: string };

export type AuditEntry = {
  action: AuditAction;
  /** Leave out for system events or unknown people (for example a failed login for an unknown email). */
  actor?: AuditActor | null;
  claimId?: string | null;
  claimReference?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  /** The value before the change and after it (for status changes and edits). */
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  detail?: string | null;
};

// ------------------------------------------------------------
// SECTION 2: Write one entry
// ------------------------------------------------------------
/** Saves one audit entry using the given connection or transaction. */
export async function writeAudit(db: Db, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      actorId: entry.actor?.id ?? null,
      actorRole: entry.actor?.role ?? null,
      actorLabel: entry.actor?.label ?? null,
      claimId: entry.claimId ?? null,
      claimReference: entry.claimReference ?? null,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      beforeValue: entry.before,
      afterValue: entry.after,
      detail: entry.detail ?? null,
    },
  });
}
// ------------------------------------------------------------
// SECTION 3: Who is acting?
// ------------------------------------------------------------
/** Builds the audit "who" from a signed-in user. */
export function actorFromUser(user: AuthUser): AuditActor {
  return { id: user.id, role: user.role, label: `${user.firstName} ${user.lastName}` };
}
