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

import type { ClaimStatus } from '@claimtrack/shared';
import type { ClaimPriority } from '@/staff/types';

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
  };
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
