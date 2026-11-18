/**
 * ============================================================
 * FILE: shared/src/claimStatus.ts
 * PURPOSE: The list of claim statuses, their display names, and which ones count as "open".
 * USED BY: the database schema, the API rules, the dashboard and the status pills.
 * HOW IT WORKS (plain English): 1) CLAIM_STATUSES is the complete list, in
 *   life-cycle order 2) the ClaimStatus type means "one of those words"
 *   3) OPEN_STATUSES are the ones still needing work, used for "open claims"
 *   counts and the NIC deadline clock.
 *   NOTE: "At risk" is NOT a status. It is calculated from dates (Stage 6).
 * RELATED REQUIREMENT: Section 5.2 status tracking; Section 5.3 status state machine
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The statuses
// What it does: every status a claim can have.
// Why: DECISION_PENDING is the step where an officer's recommendation waits for a supervisor.
// ------------------------------------------------------------
export const CLAIM_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFORMATION_REQUESTED',
  'ASSESSMENT',
  'DECISION_PENDING',
  'APPROVED',
  'DECLINED',
  'SETTLEMENT_RECORDED',
  'CLOSED',
] as const;

export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

// ------------------------------------------------------------
// SECTION 2: Plain-English names for the screens
// ------------------------------------------------------------
export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  INFORMATION_REQUESTED: 'Information requested',
  ASSESSMENT: 'Assessment',
  DECISION_PENDING: 'Decision pending',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  SETTLEMENT_RECORDED: 'Settlement recorded',
  CLOSED: 'Closed',
};

// ------------------------------------------------------------
// SECTION 3: Open versus finished
// What it does: "open" means the insurer still has work to do on the claim.
// Why: drafts have not reached the insurer, and declined/settled/closed claims are finished.
// ------------------------------------------------------------
export const OPEN_STATUSES: readonly ClaimStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFORMATION_REQUESTED',
  'ASSESSMENT',
  'DECISION_PENDING',
  'APPROVED',
];

/** Returns true if the claim still needs work from the insurer. */
export function isOpenStatus(status: ClaimStatus): boolean {
  return OPEN_STATUSES.includes(status);
}
