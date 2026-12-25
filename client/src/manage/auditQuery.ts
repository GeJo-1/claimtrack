/**
 * ============================================================
 * FILE: client/src/manage/auditQuery.ts
 * PURPOSE: Turns the audit screen's filter boxes into the web address text the server expects.
 * USED BY: client/src/pages/AuditLogPage.tsx (the list, "Load more" and the CSV download link).
 * HOW IT WORKS (plain English): 1) empty boxes are left out 2) a "from" date means the very start of that
 *   day and a "to" date means the very end of that day (in UTC), so picking the same day twice shows
 *   that whole day 3) the list and the CSV download use the SAME text, so the file always matches what
 *   is on screen.
 * RELATED REQUIREMENT: Section 5.4 (audit viewer filters); Section 5.5 (exports)
 * ============================================================
 */

export type AuditFilters = {
  action: string;
  role: string;
  person: string;
  claim: string;
  /** A day, as the date box gives it: "2026-12-01". */
  from: string;
  to: string;
};

export const NO_AUDIT_FILTERS: AuditFilters = {
  action: '',
  role: '',
  person: '',
  claim: '',
  from: '',
  to: '',
};

/** How many filters are filled in. */
export const countAuditFilters = (filters: AuditFilters): number =>
  Object.values(filters).filter((value) => value.trim() !== '').length;

/** The filters as "action=...&actor=...", without paging. Empty when no filter is set. */
export function auditFilterQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.action) params.set('action', filters.action);
  if (filters.role) params.set('actorRole', filters.role);
  if (filters.person.trim()) params.set('actor', filters.person.trim());
  if (filters.claim.trim()) params.set('claimReference', filters.claim.trim());
  if (filters.from) params.set('from', `${filters.from}T00:00:00.000Z`);
  if (filters.to) params.set('to', `${filters.to}T23:59:59.999Z`);
  return params.toString();
}
