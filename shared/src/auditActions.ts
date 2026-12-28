/**
 * ============================================================
 * FILE: shared/src/auditActions.ts
 * PURPOSE: The fixed list of things the audit trail records, with plain-English names for each.
 * USED BY: the database schema, the audit writer, the audit-log filters, the audit screen and its CSV export.
 * HOW IT WORKS (plain English): every important action gets exactly one name
 *   from this list, so the audit viewer can filter on it reliably. AUDIT_ACTION_LABELS gives each
 *   one a short sentence-style name for screens and exports ("Status changed"). Because the labels
 *   are typed as a record of EVERY action, adding a new action without a label is a code error.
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
  'PROFILE_UPDATED',
  'PASSWORD_CHANGED',
  'PASSWORD_CHANGE_FAILED',
  'USER_PASSWORD_RESET',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

// ------------------------------------------------------------
// SECTION 2: Plain-English names
// ------------------------------------------------------------
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  LOGIN_SUCCESS: 'Signed in',
  LOGIN_FAILED: 'Sign-in failed',
  LOGOUT: 'Signed out',
  CLAIM_CREATED: 'Claim started',
  CLAIM_SUBMITTED: 'Claim submitted',
  DOCUMENT_UPLOADED: 'Document uploaded',
  DOCUMENT_DOWNLOADED: 'Document opened or downloaded',
  STATUS_CHANGED: 'Status changed',
  CLAIM_ASSIGNED: 'Claim assigned',
  NOTE_ADDED: 'Internal note added',
  INFO_REQUESTED: 'Information requested',
  INFO_RESPONDED: 'Customer replied',
  DECISION_RECOMMENDED: 'Decision recommended',
  DECISION_CONFIRMED: 'Decision confirmed',
  USER_CREATED: 'User created',
  USER_ROLE_CHANGED: 'User role changed',
  USER_DEACTIVATED: 'User deactivated',
  USER_REACTIVATED: 'User reactivated',
  SETTINGS_CHANGED: 'Settings changed',
  PERMISSION_DENIED: 'Access refused',
  DRAFT_DELETED: 'Draft deleted',
  DOCUMENT_DELETED: 'Document deleted',
  PROFILE_UPDATED: 'Profile updated',
  PASSWORD_CHANGED: 'Password changed',
  PASSWORD_CHANGE_FAILED: 'Password change refused',
  USER_PASSWORD_RESET: 'User password reset',
};
