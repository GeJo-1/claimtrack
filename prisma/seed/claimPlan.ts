/**
 * ============================================================
 * FILE: prisma/seed/claimPlan.ts
 * PURPOSE: The planned list of 54 synthetic claims: the "script" for the demo data.
 * USED BY: prisma/seed/claims.ts.
 * HOW IT WORKS (plain English): each row says: the final status, the claim type,
 *   how many days ago it was submitted (ageDays), how many days it has been in its
 *   current status (inCurrentDays), and optional special cases (overdue replies,
 *   duplicates, overrides, and so on). Edit a row to change the demo data.
 * RELATED REQUIREMENT: Section 10: 40-60 claims spread across types, statuses and ages,
 *   including some near the NIC deadline and some overdue
 * ============================================================
 */

import type { ClaimStatus } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
export type PlanOptions = {
  /** Email of a specific customer (to plant a frequent claimant). */
  customer?: string;
  /** Claim passed through an information request and back before reaching its status. */
  infoLoop?: boolean;
  /** A supervisor sent the claim back to assessment once. */
  sentBack?: boolean;
  /** Index (0-3) of the assigned officer, to unbalance workloads. */
  officer?: number;
  priority?: 'LOW' | 'NORMAL' | 'HIGH';
  /** Index (0-based) of an earlier row whose policy, vehicle, customer and incident date to copy. */
  dupOf?: number;
  /** For APPROVED claims: how long ago the customer signed the discharge voucher. */
  voucherSignedDaysAgo?: number;
  /** The supervisor approved although the officer recommended a decline. */
  override?: boolean;
  /** Settlement was recorded after the payment window. */
  lateSettlement?: boolean;
  /** The open information request's reply-by date has already passed. */
  replyOverdue?: boolean;
  /** For DECISION_PENDING claims: what the officer recommended. */
  recommend?: 'APPROVE' | 'DECLINE';
  /** For DRAFT claims: how far through the wizard (1-3). */
  wizardStep?: number;
};

export type PlanRow = {
  status: ClaimStatus;
  type: string;
  ageDays: number;
  inCurrentDays: number;
  options?: PlanOptions;
};

const KOJO = 'kojo.appiah@claimtrack.demo';

// ------------------------------------------------------------
// SECTION 2: The plan
// What it does: 54 rows, grouped by status.
// Why: for a claim still in its first stage, ageDays and inCurrentDays are equal.
// ------------------------------------------------------------
export const CLAIM_PLAN: PlanRow[] = [
  // Drafts (4)
  {
    status: 'DRAFT',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 1,
    inCurrentDays: 1,
    options: { wizardStep: 2 },
  },
  {
    status: 'DRAFT',
    type: 'FIRE_PROPERTY',
    ageDays: 6,
    inCurrentDays: 6,
    options: { wizardStep: 3 },
  },
  {
    status: 'DRAFT',
    type: 'THEFT_BURGLARY',
    ageDays: 0.4,
    inCurrentDays: 0.4,
    options: { wizardStep: 1 },
  },
  {
    status: 'DRAFT',
    type: 'PERSONAL_ACCIDENT',
    ageDays: 12,
    inCurrentDays: 12,
    options: { wizardStep: 3 },
  },

  // Submitted, waiting for an officer (6)
  {
    status: 'SUBMITTED',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 0.3,
    inCurrentDays: 0.3,
    options: { customer: KOJO },
  },
  { status: 'SUBMITTED', type: 'THEFT_BURGLARY', ageDays: 1.2, inCurrentDays: 1.2 },
  { status: 'SUBMITTED', type: 'FIRE_PROPERTY', ageDays: 2.5, inCurrentDays: 2.5 },
  { status: 'SUBMITTED', type: 'MARINE_GOODS', ageDays: 4.8, inCurrentDays: 4.8 },
  {
    status: 'SUBMITTED',
    type: 'LIABILITY',
    ageDays: 9,
    inCurrentDays: 9,
    options: { priority: 'HIGH' },
  },
  { status: 'SUBMITTED', type: 'MOTOR_THIRD_PARTY', ageDays: 0.8, inCurrentDays: 0.8 },

  // Under review (10)
  { status: 'UNDER_REVIEW', type: 'MOTOR_OWN_DAMAGE', ageDays: 3, inCurrentDays: 2 }, // index 10: the "original" of a duplicate pair
  {
    status: 'UNDER_REVIEW',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 3.5,
    inCurrentDays: 2.5,
    options: { customer: KOJO },
  },
  { status: 'UNDER_REVIEW', type: 'MOTOR_THIRD_PARTY', ageDays: 5, inCurrentDays: 3 },
  { status: 'UNDER_REVIEW', type: 'FIRE_PROPERTY', ageDays: 6.5, inCurrentDays: 4.5 },
  { status: 'UNDER_REVIEW', type: 'THEFT_BURGLARY', ageDays: 8, inCurrentDays: 6 },
  { status: 'UNDER_REVIEW', type: 'PERSONAL_ACCIDENT', ageDays: 11, inCurrentDays: 8 },
  {
    status: 'UNDER_REVIEW',
    type: 'MARINE_GOODS',
    ageDays: 14,
    inCurrentDays: 9,
    options: { priority: 'HIGH' },
  },
  {
    status: 'UNDER_REVIEW',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 1.5,
    inCurrentDays: 0.7,
    options: { customer: KOJO },
  },
  { status: 'UNDER_REVIEW', type: 'LIABILITY', ageDays: 20, inCurrentDays: 13 },
  {
    status: 'UNDER_REVIEW',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 1.5,
    inCurrentDays: 0.8,
    options: { dupOf: 10 },
  }, // the duplicate

  // Information requested (7)
  { status: 'INFORMATION_REQUESTED', type: 'MOTOR_OWN_DAMAGE', ageDays: 6, inCurrentDays: 3.5 },
  {
    status: 'INFORMATION_REQUESTED',
    type: 'THEFT_BURGLARY',
    ageDays: 9,
    inCurrentDays: 6,
    options: { replyOverdue: true },
  },
  {
    status: 'INFORMATION_REQUESTED',
    type: 'FIRE_PROPERTY',
    ageDays: 16,
    inCurrentDays: 11,
    options: { replyOverdue: true, priority: 'HIGH' },
  },
  { status: 'INFORMATION_REQUESTED', type: 'PERSONAL_ACCIDENT', ageDays: 4, inCurrentDays: 1.5 },
  { status: 'INFORMATION_REQUESTED', type: 'MARINE_GOODS', ageDays: 12, inCurrentDays: 5 },
  {
    status: 'INFORMATION_REQUESTED',
    type: 'MOTOR_THIRD_PARTY',
    ageDays: 22,
    inCurrentDays: 15,
    options: { replyOverdue: true },
  },
  { status: 'INFORMATION_REQUESTED', type: 'LIABILITY', ageDays: 7, inCurrentDays: 2.5 },

  // Assessment (8)
  { status: 'ASSESSMENT', type: 'MOTOR_OWN_DAMAGE', ageDays: 8, inCurrentDays: 3 },
  {
    status: 'ASSESSMENT',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 12,
    inCurrentDays: 5,
    options: { infoLoop: true },
  },
  {
    status: 'ASSESSMENT',
    type: 'FIRE_PROPERTY',
    ageDays: 18,
    inCurrentDays: 9,
    options: { priority: 'HIGH' },
  },
  {
    status: 'ASSESSMENT',
    type: 'THEFT_BURGLARY',
    ageDays: 10,
    inCurrentDays: 4,
    options: { customer: KOJO },
  },
  { status: 'ASSESSMENT', type: 'MARINE_GOODS', ageDays: 25, inCurrentDays: 12 },
  {
    status: 'ASSESSMENT',
    type: 'PERSONAL_ACCIDENT',
    ageDays: 13,
    inCurrentDays: 6,
    options: { sentBack: true },
  },
  {
    status: 'ASSESSMENT',
    type: 'MOTOR_THIRD_PARTY',
    ageDays: 15,
    inCurrentDays: 7,
    options: { infoLoop: true },
  },
  { status: 'ASSESSMENT', type: 'LIABILITY', ageDays: 31, inCurrentDays: 14 },

  // Decision pending, waiting for a supervisor (4)
  { status: 'DECISION_PENDING', type: 'MOTOR_OWN_DAMAGE', ageDays: 9, inCurrentDays: 1.5 },
  { status: 'DECISION_PENDING', type: 'FIRE_PROPERTY', ageDays: 19, inCurrentDays: 0.6 },
  {
    status: 'DECISION_PENDING',
    type: 'THEFT_BURGLARY',
    ageDays: 14,
    inCurrentDays: 2.8,
    options: { recommend: 'DECLINE' },
  },
  { status: 'DECISION_PENDING', type: 'MOTOR_THIRD_PARTY', ageDays: 11, inCurrentDays: 4 },

  // Approved: the NIC clock cases (5)
  { status: 'APPROVED', type: 'MOTOR_OWN_DAMAGE', ageDays: 12, inCurrentDays: 0.5 },
  { status: 'APPROVED', type: 'FIRE_PROPERTY', ageDays: 20, inCurrentDays: 2.4 },
  {
    status: 'APPROVED',
    type: 'MOTOR_OWN_DAMAGE',
    ageDays: 17,
    inCurrentDays: 3.2,
    options: { override: true },
  },
  { status: 'APPROVED', type: 'THEFT_BURGLARY', ageDays: 28, inCurrentDays: 7 },
  {
    status: 'APPROVED',
    type: 'PERSONAL_ACCIDENT',
    ageDays: 24,
    inCurrentDays: 5,
    options: { voucherSignedDaysAgo: 3.5 },
  },

  // Declined (3)
  { status: 'DECLINED', type: 'MOTOR_OWN_DAMAGE', ageDays: 21, inCurrentDays: 12 },
  { status: 'DECLINED', type: 'LIABILITY', ageDays: 34, inCurrentDays: 20 },
  { status: 'DECLINED', type: 'THEFT_BURGLARY', ageDays: 27, inCurrentDays: 8 },

  // Settlement recorded (4)
  { status: 'SETTLEMENT_RECORDED', type: 'MOTOR_OWN_DAMAGE', ageDays: 30, inCurrentDays: 3 },
  { status: 'SETTLEMENT_RECORDED', type: 'FIRE_PROPERTY', ageDays: 45, inCurrentDays: 6 },
  {
    status: 'SETTLEMENT_RECORDED',
    type: 'MOTOR_THIRD_PARTY',
    ageDays: 38,
    inCurrentDays: 2,
    options: { lateSettlement: true },
  },
  { status: 'SETTLEMENT_RECORDED', type: 'PERSONAL_ACCIDENT', ageDays: 33, inCurrentDays: 4 },

  // Closed (3)
  { status: 'CLOSED', type: 'MOTOR_OWN_DAMAGE', ageDays: 55, inCurrentDays: 10 },
  { status: 'CLOSED', type: 'MARINE_GOODS', ageDays: 62, inCurrentDays: 16 },
  { status: 'CLOSED', type: 'PERSONAL_ACCIDENT', ageDays: 70, inCurrentDays: 22 },
];
