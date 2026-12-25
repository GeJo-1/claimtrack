/**
 * ============================================================
 * FILE: client/src/manage/types.ts
 * PURPOSE: The shape of the data the management dashboard receives from the server.
 * USED BY: the management dashboard page and its charts.
 * HOW IT WORKS (plain English): a plain description of what GET /api/staff/dashboard sends. It
 *   mirrors server/src/dashboard/buildDashboard.ts. Dates arrive as text; anything not known is null.
 * RELATED REQUIREMENT: Section 5.5 (management dashboard)
 * ============================================================
 */

import type { AuditAction, ClaimStatus, Role } from '@claimtrack/shared';
import type { ClaimPriority, SlaClock } from '@/staff/types';

export type DashboardData = {
  generatedAt: string;
  kpis: {
    total: number;
    open: number;
    newThisWeek: number;
    /** Average whole days since submission across open claims; null when none are open. */
    avgOpenAgeDays: number | null;
    unassigned: number;
    awaitingDecision: number;
    waitingOnCustomer: number;
    /** Claims whose NIC deadline is amber, red or overdue. */
    atRisk: number;
  };
  /** How many running NIC deadlines are in each colour. */
  sla: { green: number; amber: number; red: number; overdue: number };
  byStatus: { status: ClaimStatus; count: number }[];
  byType: { code: string; name: string; count: number }[];
  receivedByDay: { date: string; count: number }[];
  ageing: { key: string; label: string; count: number }[];
  workload: {
    people: {
      id: string;
      name: string;
      role: 'CLAIMS_OFFICER' | 'SUPERVISOR';
      openClaims: number;
    }[];
    unassigned: number;
  };
  attention: {
    rules: { unassignedDays: number; stalledDays: number; highPriorityDays: number };
    total: number;
    claims: {
      id: string;
      reference: string | null;
      status: ClaimStatus;
      priority: ClaimPriority;
      typeName: string;
      ageDays: number;
      assignedTo: string | null;
      reasons: string[];
    }[];
  };
};

/** One claim with a NIC deadline running, as listed on the SLA monitor. */
export type SlaMonitorClaim = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  priority: ClaimPriority;
  typeName: string;
  assignedTo: string | null;
  sla: SlaClock;
};

export type SlaMonitorData = {
  generatedAt: string;
  /** Nearest deadline first. */
  claims: SlaMonitorClaim[];
  rules: {
    dischargeVoucherDays: number;
    dischargeVoucherDayType: 'working' | 'calendar';
    paymentWorkingDays: number;
    amberWhenDaysLeft: number;
    redWhenDaysLeft: number;
    workingWeekdays: number[];
  };
  /** How many public holidays are in the list (they do not count as working days). */
  holidayCount: number;
};

// ------------------------------------------------------------
// Bottlenecks and review flags (the insights screen)
// ------------------------------------------------------------
export type InsightStage = {
  status: ClaimStatus;
  /** Who holds the claim at this stage: "Claims team", "Customer", "Supervisor"... */
  holder: string;
  /** False when the wait is on the customer, so it is not counted as the team's delay. */
  teamOwned: boolean;
  waitingNow: number;
  longestWaitDays: number;
  completedStays: number;
  avgStayDays: number | null;
  longestStayDays: number | null;
};

export type FlagKind = 'POSSIBLE_DUPLICATE' | 'REPEAT_CLAIMANT' | 'HIGH_AMOUNT' | 'LATE_REPORT';

export type InsightFlag = {
  kind: FlagKind;
  claims: { id: string; reference: string | null; typeName: string }[];
  reason: string;
};

export type InsightsData = {
  generatedAt: string;
  /** Finished stays needed before a stage can be called the slowest. */
  minSample: number;
  stages: InsightStage[];
  slowestStage: ClaimStatus | null;
  longestWaitingStage: ClaimStatus | null;
  flags: {
    rules: {
      repeatClaims: { count: number; withinDays: number };
      highAmount: { timesTypical: number; minClaimsOfType: number };
      lateReportDays: number;
    };
    total: number;
    byKind: { kind: FlagKind; label: string; count: number }[];
    items: InsightFlag[];
  };
};

// ------------------------------------------------------------
// The audit log screen
// ------------------------------------------------------------
/** One audit entry as the audit screen uses it (the server sends more; the screen ignores the rest). */
export type AuditEntry = {
  id: number;
  createdAt: string;
  action: AuditAction;
  actorRole: Role | null;
  actorLabel: string | null;
  claimId: string | null;
  claimReference: string | null;
  detail: string | null;
};

export type AuditResponse = {
  entries: AuditEntry[];
  /** Pass this back as "cursor" to get the next page; null when there are no more. */
  nextCursor: number | null;
};
