/**
 * ============================================================
 * FILE: server/src/dashboard/buildDashboard.ts
 * PURPOSE: Turns the list of submitted claims into every number on the management dashboard.
 * USED BY: server/src/routes/staff.ts (GET /api/staff/dashboard) and server/src/tests/dashboard.test.ts.
 * HOW IT WORKS (plain English): 1) the route reads each submitted claim ONCE (one snapshot), so
 *   every figure on the screen agrees with every other figure 2) this file only counts and groups;
 *   it never talks to the database, which makes it easy to test with a small made-up list
 *   3) every figure is a plain count or average of real records, labelled honestly (for example
 *   "average age of open claims", never "time saved") 4) "needs attention" follows three written
 *   rules (see ATTENTION_RULES) so a supervisor can see WHY a claim is listed.
 * RELATED REQUIREMENT: Section 5.5 (management dashboard, all numbers from real records);
 *   Goal 3 (operational visibility)
 * ============================================================
 */

import { OPEN_STATUSES, type ClaimStatus } from '@claimtrack/shared';
import { isAtRisk, type SlaClock } from '../sla/slaClock';

// ------------------------------------------------------------
// SECTION 1: Rules and settings (change them here)
// ------------------------------------------------------------
const DAY_MS = 86_400_000;

/** The order statuses appear in on the dashboard (the claim's journey). */
export const DASHBOARD_STATUS_ORDER: readonly ClaimStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'INFORMATION_REQUESTED',
  'ASSESSMENT',
  'DECISION_PENDING',
  'APPROVED',
  'DECLINED',
  'SETTLEMENT_RECORDED',
  'CLOSED',
];

/** Ageing buckets for open claims, by whole days since submission. */
const AGEING_BUCKETS = [
  { key: '0-3', label: '0 to 3 days', from: 0, to: 3 },
  { key: '4-7', label: '4 to 7 days', from: 4, to: 7 },
  { key: '8-14', label: '8 to 14 days', from: 8, to: 14 },
  { key: '15+', label: '15 days or more', from: 15, to: Number.POSITIVE_INFINITY },
] as const;

/** How many days the "received over time" chart covers, ending today. */
export const RECEIVED_CHART_DAYS = 30;

/**
 * "Needs attention" rules. A claim is listed when it is OPEN and breaks at least one rule.
 * (A claim waiting for the customer's reply is never "stalled": the delay is not the team's.)
 */
export const ATTENTION_RULES = {
  /** Open and nobody has it, for this many days or more. */
  unassignedDays: 2,
  /** Open, not waiting on the customer, and no status change for this many days or more. */
  stalledDays: 7,
  /** High priority and open for this many days or more. */
  highPriorityDays: 3,
} as const;

/** How many claims the "needs attention" list shows (the full count is reported too). */
export const ATTENTION_LIST_SIZE = 8;

// ------------------------------------------------------------
// SECTION 2: What goes in and what comes out
// ------------------------------------------------------------
export type DashboardClaimRow = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  submittedAt: Date | null;
  statusChangedAt: Date;
  claimType: { code: string; name: string };
  assignedOfficer: { id: string; firstName: string; lastName: string } | null;
  /** The NIC deadline clock, or null when no deadline is running for this claim. */
  sla: SlaClock | null;
};

export type DashboardPerson = {
  id: string;
  firstName: string;
  lastName: string;
  role: 'CLAIMS_OFFICER' | 'SUPERVISOR';
  active: boolean;
};

export type DashboardSummary = {
  generatedAt: string;
  kpis: {
    /** Every submitted claim (drafts are never counted). */
    total: number;
    open: number;
    newThisWeek: number;
    /** Average whole days since submission, across OPEN claims; null when none are open. */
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
    people: { id: string; name: string; role: DashboardPerson['role']; openClaims: number }[];
    unassigned: number;
  };
  attention: {
    /** The written rules behind the list, so the screen can state them without repeating the numbers. */
    rules: typeof ATTENTION_RULES;
    total: number;
    claims: {
      id: string;
      reference: string | null;
      status: ClaimStatus;
      priority: DashboardClaimRow['priority'];
      typeName: string;
      ageDays: number;
      assignedTo: string | null;
      reasons: string[];
    }[];
  };
};

// ------------------------------------------------------------
// SECTION 3: Small helpers
// ------------------------------------------------------------
const OPEN = new Set<string>(OPEN_STATUSES);

const wholeDays = (from: Date, now: Date): number =>
  Math.max(Math.floor((now.getTime() - from.getTime()) / DAY_MS), 0);

const dayWord = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** "2026-12-23": the calendar day (in UTC, which is Ghana time) of a moment. */
const dayKey = (moment: Date): string => moment.toISOString().slice(0, 10);

const nameOf = (person: { firstName: string; lastName: string }): string =>
  `${person.firstName} ${person.lastName}`;

/** Words for a NIC deadline that is amber, red or overdue; null when it is fine or absent. */
function deadlineReason(clock: SlaClock | null): string | null {
  if (!clock || !isAtRisk(clock)) return null;
  const what = clock.stage === 'PAYMENT' ? 'Payment' : 'Discharge voucher';
  if (clock.daysLeft < 0) return `${what} deadline overdue by ${dayWord(-clock.daysLeft)}`;
  if (clock.daysLeft === 0) return `${what} deadline is today`;
  return `${what} deadline in ${dayWord(clock.daysLeft)}`;
}

// ------------------------------------------------------------
// SECTION 4: The calculation
// ------------------------------------------------------------
/** Takes every submitted claim, the staff list and "now"; returns the whole dashboard. */
export function buildDashboard(
  rows: readonly DashboardClaimRow[],
  people: readonly DashboardPerson[],
  now: Date,
): DashboardSummary {
  const open = rows.filter((row) => OPEN.has(row.status));

  // ---- Headline figures ----
  const weekAgo = now.getTime() - 7 * DAY_MS;
  const openAges = open.flatMap((row) =>
    row.submittedAt ? [wholeDays(row.submittedAt, now)] : [],
  );
  const avgOpenAgeDays =
    openAges.length === 0
      ? null
      : Math.round((openAges.reduce((sum, age) => sum + age, 0) / openAges.length) * 10) / 10;

  // ---- By status (every status, in journey order, zero included) ----
  const statusCounts = new Map<ClaimStatus, number>();
  for (const row of rows) statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);

  // ---- By type (only types that have claims; biggest first) ----
  const typeCounts = new Map<string, { code: string; name: string; count: number }>();
  for (const row of rows) {
    const found = typeCounts.get(row.claimType.code);
    if (found) found.count += 1;
    else typeCounts.set(row.claimType.code, { ...row.claimType, count: 1 });
  }

  // ---- Received per day, for the last N days (zero days included) ----
  const perDay = new Map<string, number>();
  for (const row of rows) {
    if (!row.submittedAt) continue;
    const key = dayKey(row.submittedAt);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const receivedByDay = Array.from({ length: RECEIVED_CHART_DAYS }, (_, index) => {
    const date = dayKey(new Date(now.getTime() - (RECEIVED_CHART_DAYS - 1 - index) * DAY_MS));
    return { date, count: perDay.get(date) ?? 0 };
  });

  // ---- Ageing of open claims ----
  const ageing = AGEING_BUCKETS.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    count: openAges.filter((age) => age >= bucket.from && age <= bucket.to).length,
  }));

  // ---- Workload: open claims per person (active staff always listed, even with none) ----
  const holding = new Map<string, number>();
  for (const row of open) {
    if (row.assignedOfficer)
      holding.set(row.assignedOfficer.id, (holding.get(row.assignedOfficer.id) ?? 0) + 1);
  }
  const listed = people
    .filter((person) => person.active || (holding.get(person.id) ?? 0) > 0)
    .map((person) => ({
      id: person.id,
      name: nameOf(person),
      role: person.role,
      openClaims: holding.get(person.id) ?? 0,
    }))
    .sort((a, b) => b.openClaims - a.openClaims || a.name.localeCompare(b.name));
  // A holder missing from the staff list still counts, so the totals always add up.
  const knownIds = new Set(people.map((person) => person.id));
  for (const row of open) {
    const holder = row.assignedOfficer;
    if (holder && !knownIds.has(holder.id)) {
      knownIds.add(holder.id);
      listed.push({
        id: holder.id,
        name: nameOf(holder),
        role: 'CLAIMS_OFFICER',
        openClaims: holding.get(holder.id) ?? 0,
      });
    }
  }
  const unassigned = open.filter((row) => row.assignedOfficer === null).length;

  // ---- NIC deadlines ----
  const slaCounts = { green: 0, amber: 0, red: 0, overdue: 0 };
  for (const row of rows) {
    if (!row.sla) continue;
    if (row.sla.level === 'GREEN') slaCounts.green += 1;
    else if (row.sla.level === 'AMBER') slaCounts.amber += 1;
    else if (row.sla.level === 'RED') slaCounts.red += 1;
    else slaCounts.overdue += 1;
  }

  // ---- Needs attention ----
  // Open claims, plus any claim with a running NIC deadline (a claim can be approved and still owe payment).
  const candidates = rows.filter((row) => OPEN.has(row.status) || row.sla !== null);
  const flagged = candidates.flatMap((row) => {
    if (!row.submittedAt) return [];
    const ageDays = wholeDays(row.submittedAt, now);
    const sinceChange = wholeDays(row.statusChangedAt, now);
    const reasons: string[] = [];
    // The three team rules apply to OPEN claims only; the deadline rule applies to any running clock.
    const isOpen = OPEN.has(row.status);
    if (isOpen && row.assignedOfficer === null && ageDays >= ATTENTION_RULES.unassignedDays)
      reasons.push(`Unassigned for ${dayWord(ageDays)}`);
    if (
      isOpen &&
      row.status !== 'INFORMATION_REQUESTED' &&
      sinceChange >= ATTENTION_RULES.stalledDays
    )
      reasons.push(`No movement for ${dayWord(sinceChange)}`);
    if (isOpen && row.priority === 'HIGH' && ageDays >= ATTENTION_RULES.highPriorityDays)
      reasons.push(`High priority, ${dayWord(ageDays)} old`);
    const deadline = deadlineReason(row.sla);
    if (deadline) reasons.push(deadline);
    if (reasons.length === 0) return [];
    return [
      {
        id: row.id,
        reference: row.reference,
        status: row.status,
        priority: row.priority,
        typeName: row.claimType.name,
        ageDays,
        assignedTo: row.assignedOfficer ? nameOf(row.assignedOfficer) : null,
        reasons,
      },
    ];
  });
  flagged.sort(
    (a, b) => b.ageDays - a.ageDays || (a.reference ?? '').localeCompare(b.reference ?? ''),
  );

  return {
    generatedAt: now.toISOString(),
    kpis: {
      total: rows.length,
      open: open.length,
      newThisWeek: rows.filter((row) => row.submittedAt && row.submittedAt.getTime() >= weekAgo)
        .length,
      avgOpenAgeDays,
      unassigned,
      awaitingDecision: rows.filter((row) => row.status === 'DECISION_PENDING').length,
      waitingOnCustomer: rows.filter((row) => row.status === 'INFORMATION_REQUESTED').length,
      atRisk: rows.filter((row) => isAtRisk(row.sla)).length,
    },
    sla: slaCounts,
    byStatus: DASHBOARD_STATUS_ORDER.map((status) => ({
      status,
      count: statusCounts.get(status) ?? 0,
    })),
    byType: [...typeCounts.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    ),
    receivedByDay,
    ageing,
    workload: { people: listed, unassigned },
    attention: {
      rules: ATTENTION_RULES,
      total: flagged.length,
      claims: flagged.slice(0, ATTENTION_LIST_SIZE),
    },
  };
}
