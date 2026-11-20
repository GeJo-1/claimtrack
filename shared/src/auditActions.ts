/**
 * ============================================================
 * FILE: shared/src/auditActions.ts
 * PURPOSE: The fixed list of things the audit trail records.
 * USED BY: the database schema, the audit writer and the audit-log filters.
 * HOW IT WORKS (plain English): every important action gets exactly one name
 *   from this list, so the audit viewer can filter on it reliably.
 * RELATED REQUIREMENT: Section 5.4 audit trail; Section 8 accountability
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The actions
// ------------------------------------------------------------
export const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGOUT',
  'CLAIM_CREATED',
  'CLAIM_SUBMITTED',
  'DOCUMENT_UPLOADED',
  'DOCUMENT_DOWNLOADED',
  'STATUS_CHANGED',
  'CLAIM_ASSIGNED',
  'NOTE_ADDED',
  'INFO_REQUESTED',
  'INFO_RESPONDED',
  'DECISION_RECOMMENDED',
  'DECISION_CONFIRMED',
  'USER_CREATED',
  'USER_ROLE_CHANGED',
  'USER_DEACTIVATED',
  'USER_REACTIVATED',
  'SETTINGS_CHANGED',
  'PERMISSION_DENIED',
  'DRAFT_DELETED',
  'DOCUMENT_DELETED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];
