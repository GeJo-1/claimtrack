/**
 * ============================================================
 * FILE: client/src/staff/types.ts
 * PURPOSE: The shapes of the data the staff screens receive from the server.
 * USED BY: the staff queue, the work dashboard and the claim workspace.
 * HOW IT WORKS (plain English): plain descriptions of what /api/staff sends. Dates arrive as text,
 *   money as text such as "4500.00", and anything not set yet is null.
 * RELATED REQUIREMENT: Section 5.3 (staff queue and workspace)
 * ============================================================
 */

import type { ClaimStatus, StaffQueueQuery } from '@claimtrack/shared';

export type ClaimPriority = NonNullable<StaffQueueQuery['priority']>;

/** One row of the staff work queue. */
export type QueueClaim = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  priority: ClaimPriority;
  submittedAt: string | null;
  statusChangedAt: string;
  /** Whole days since submission (calculated by the server). */
  ageDays: number | null;
  estimatedLossGhs: string | null;
  claimType: { code: string; name: string; icon: string | null };
  customer: { firstName: string; lastName: string };
  assignedOfficer: { id: string; firstName: string; lastName: string } | null;
};

/** Counts for the queue's tabs. They ignore the filters, so the numbers stay steady. */
export type QueueTotals = {
  all: number;
  unassigned: number;
  mine: number;
  byStatus: Partial<Record<ClaimStatus, number>>;
};

export type QueueResponse = {
  claims: QueueClaim[];
  total: number;
  page: number;
  pageSize: number;
  totals: QueueTotals;
};

/** An officer or supervisor who can be given a claim. */
export type OfficerInfo = {
  id: string;
  firstName: string;
  lastName: string;
  role: 'CLAIMS_OFFICER' | 'SUPERVISOR';
  openClaims: number;
};
