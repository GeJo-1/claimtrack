/**
 * ============================================================
 * FILE: server/src/insights/buildInsights.ts
 * PURPOSE: Works out (1) where claims wait the longest and (2) which claims deserve a second look.
 * USED BY: server/src/routes/staff.ts (GET /api/staff/insights) and server/src/tests/insights.test.ts.
 * HOW IT WORKS (plain English):
 *   BOTTLENECKS: 1) every claim's timeline records each time its status changed 2) the time between
 *   one change and the next is "a stay" in that status 3) for each stage we report how long finished
 *   stays took (average and longest) and how long claims have been waiting there RIGHT NOW
 *   4) every stage is labelled with who holds the claim at that point (the team, the supervisor, or the
 *   customer), because a wait for the customer's reply is not the team's delay.
 *   FLAGS: four written rules (see FLAG_RULES) look for claims worth a second look: possible duplicates,
 *   many claims from one customer, an unusually large estimate for its type, and a claim reported long
 *   after the incident. A flag is a QUESTION FOR A PERSON, never a finding: nothing here changes a claim,
 *   delays it, or decides it. The screen says so in plain words.
 *   This file only counts and compares; it never talks to the database, so it is easy to test.
 * RELATED REQUIREMENT: Section 5.5 (bottleneck view, duplicate/anomaly flags); Goal 3 (operational
 *   visibility); "no automatic decisions" rule
 * ============================================================
 */

import { OPEN_STATUSES, type ClaimStatus } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: Rules and settings (change them here)
// ------------------------------------------------------------
const DAY_MS = 86_400_000;

/** A stage is only called "slowest" when at least this many finished stays back it up. */
export const MIN_SAMPLE = 3;

export const FLAG_RULES = {
  /** Same policy number (or vehicle) AND same incident date on two or more claims. */
  duplicates:
    'Two or more claims with the same policy number, or the same vehicle, on the same incident date.',
  /** This many claims from one customer, submitted within this many days. */
  repeatClaims: { count: 3, withinDays: 90 },
  /** Estimate at least this many times the middle value for its claim type (needs enough claims of that type). */
  highAmount: { timesTypical: 3, minClaimsOfType: 4 },
  /** Submitted this many days or more after the incident. */
  lateReportDays: 90,
} as const;

/** How many flags the screen lists (the full count is reported as well). */
export const FLAG_LIST_SIZE = 60;

/** The stages shown, in the order of a claim's journey, with who holds the claim in each. */
export const STAGES: readonly { status: ClaimStatus; holder: string; teamOwned: boolean }[] = [
  { status: 'SUBMITTED', holder: 'Claims team', teamOwned: true },
  { status: 'UNDER_REVIEW', holder: 'Claims officer', teamOwned: true },
  { status: 'INFORMATION_REQUESTED', holder: 'Customer', teamOwned: false },
  { status: 'ASSESSMENT', holder: 'Claims officer', teamOwned: true },
  { status: 'DECISION_PENDING', holder: 'Supervisor', teamOwned: true },
  { status: 'APPROVED', holder: 'Settlement', teamOwned: true },
];

const FLAG_LABELS = {
  POSSIBLE_DUPLICATE: 'Possible duplicate',
  REPEAT_CLAIMANT: 'Several claims from one customer',
  HIGH_AMOUNT: 'Unusually large estimate',
  LATE_REPORT: 'Reported long after the incident',
} as const;

export type FlagKind = keyof typeof FLAG_LABELS;
const FLAG_ORDER: readonly FlagKind[] = [
  'POSSIBLE_DUPLICATE',
  'REPEAT_CLAIMANT',
  'HIGH_AMOUNT',
  'LATE_REPORT',
];

// ------------------------------------------------------------
// SECTION 2: What goes in and what comes out
// ------------------------------------------------------------
export type InsightClaimRow = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  submittedAt: Date | null;
  statusChangedAt: Date;
  incidentDate: Date | null;
  policyNumber: string | null;
  vehicleRegistration: string | null;
  estimatedLossGhs: number | null;
  customerId: string;
  claimType: { code: string; name: string };
};

/** One status change from a claim's timeline. */
export type InsightEvent = { claimId: string; toStatus: ClaimStatus; createdAt: Date };

export type StageInsight = {
  status: ClaimStatus;
  holder: string;
  teamOwned: boolean;
  /** Open claims sitting in this status right now. */
  waitingNow: number;
  /** Whole days the longest-waiting claim has been here; 0 when none. */
  longestWaitDays: number;
  /** Finished stays (the claim moved on) and how long they took, in days to one decimal. */
  completedStays: number;
  avgStayDays: number | null;
  longestStayDays: number | null;
};

export type FlagItem = {
  kind: FlagKind;
  claims: { id: string; reference: string | null; typeName: string }[];
  reason: string;
};

export type InsightsSummary = {
  generatedAt: string;
  minSample: number;
  stages: StageInsight[];
  /** The stage with the longest average finished stay (needs MIN_SAMPLE stays), or null. */
  slowestStage: ClaimStatus | null;
  /** The stage holding the claim that has waited longest right now, or null when nothing is waiting. */
  longestWaitingStage: ClaimStatus | null;
  flags: {
    rules: typeof FLAG_RULES;
    total: number;
    byKind: { kind: FlagKind; label: string; count: number }[];
    items: FlagItem[];
  };
};

// ------------------------------------------------------------
// SECTION 3: Small helpers
// ------------------------------------------------------------
const OPEN = new Set<string>(OPEN_STATUSES);
const STAGE_STATUSES = new Set<string>(STAGES.map((stage) => stage.status));

const wholeDays = (from: Date, to: Date): number =>
  Math.max(Math.floor((to.getTime() - from.getTime()) / DAY_MS), 0);

const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

const dayWord = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

const dateKey = (date: Date): string => date.toISOString().slice(0, 10);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function readableDate(key: string): string {
  const [year, month, day] = key.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? ''} ${year}`;
}

/** 1234.5 becomes "1,234.50". */
function ghs(amount: number): string {
  const [whole = '0', cents = '00'] = amount.toFixed(2).split('.');
  return `GHS ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}

/** Case, spaces and dashes should not hide a match ("GR 1234-20" equals "gr123420"). */
const normalise = (text: string | null): string | null => {
  const cleaned = (text ?? '').toUpperCase().replace(/[\s-]+/g, '');
  return cleaned === '' ? null : cleaned;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

const claimInfo = (row: InsightClaimRow) => ({
  id: row.id,
  reference: row.reference,
  typeName: row.claimType.name,
});

const byReference = (a: InsightClaimRow, b: InsightClaimRow): number =>
  (a.reference ?? '').localeCompare(b.reference ?? '');

// ------------------------------------------------------------
// SECTION 4: Bottlenecks (where claims wait)
// ------------------------------------------------------------
function buildStages(rows: InsightClaimRow[], events: InsightEvent[], now: Date): StageInsight[] {
  // 1) Finished stays: for each claim, the time from one status change to the next.
  const byClaim = new Map<string, InsightEvent[]>();
  for (const event of events) {
    const list = byClaim.get(event.claimId) ?? [];
    list.push(event);
    byClaim.set(event.claimId, list);
  }
  const stays = new Map<string, number[]>();
  for (const list of byClaim.values()) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    list.forEach((event, index) => {
      const next = list[index + 1];
      if (!next || !STAGE_STATUSES.has(event.toStatus)) return; // the last change is the current stay
      const days = (next.createdAt.getTime() - event.createdAt.getTime()) / DAY_MS;
      const existing = stays.get(event.toStatus) ?? [];
      existing.push(days);
      stays.set(event.toStatus, existing);
    });
  }

  // 2) Waiting now: open claims, by the status they are in today.
  const waiting = new Map<string, number[]>();
  for (const row of rows) {
    if (!OPEN.has(row.status)) continue;
    const list = waiting.get(row.status) ?? [];
    list.push(wholeDays(row.statusChangedAt, now));
    waiting.set(row.status, list);
  }

  return STAGES.map(({ status, holder, teamOwned }) => {
    const done = stays.get(status) ?? [];
    const waits = waiting.get(status) ?? [];
    return {
      status,
      holder,
      teamOwned,
      waitingNow: waits.length,
      longestWaitDays: waits.length > 0 ? Math.max(...waits) : 0,
      completedStays: done.length,
      avgStayDays:
        done.length > 0 ? oneDecimal(done.reduce((sum, d) => sum + d, 0) / done.length) : null,
      longestStayDays: done.length > 0 ? oneDecimal(Math.max(...done)) : null,
    };
  });
}

// ------------------------------------------------------------
// SECTION 5: Flags (claims worth a second look)
// ------------------------------------------------------------
function buildFlags(rows: InsightClaimRow[], now: Date): FlagItem[] {
  const flags: FlagItem[] = [];
  const isOpen = (row: InsightClaimRow) => OPEN.has(row.status);

  // Rule 1: possible duplicates (same policy, or same vehicle, on the same incident date).
  const groups = new Map<string, { label: string; rows: InsightClaimRow[] }>();
  const addToGroup = (key: string, label: string, row: InsightClaimRow) => {
    const group = groups.get(key) ?? { label, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  };
  for (const row of rows) {
    if (!row.incidentDate) continue;
    const day = dateKey(row.incidentDate);
    const policy = normalise(row.policyNumber);
    const vehicle = normalise(row.vehicleRegistration);
    if (policy) addToGroup(`P|${policy}|${day}`, `policy ${row.policyNumber?.trim() ?? ''}`, row);
    if (vehicle)
      addToGroup(`V|${vehicle}|${day}`, `vehicle ${row.vehicleRegistration?.trim() ?? ''}`, row);
  }
  const seenSets = new Set<string>();
  for (const [key, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (group.rows.length < 2 || !group.rows.some(isOpen)) continue;
    const setKey = group.rows
      .map((row) => row.id)
      .sort()
      .join(',');
    if (seenSets.has(setKey)) continue; // the same claims already matched on another field
    seenSets.add(setKey);
    const day = readableDate(key.split('|')[2] ?? '');
    flags.push({
      kind: 'POSSIBLE_DUPLICATE',
      claims: [...group.rows].sort(byReference).map(claimInfo),
      reason: `${group.rows.length} claims share ${group.label} and the incident date ${day}.`,
    });
  }

  // Rule 2: several claims from one customer in a short time.
  const { count, withinDays } = FLAG_RULES.repeatClaims;
  const byCustomer = new Map<string, InsightClaimRow[]>();
  for (const row of rows) {
    if (!row.submittedAt || wholeDays(row.submittedAt, now) > withinDays) continue;
    const list = byCustomer.get(row.customerId) ?? [];
    list.push(row);
    byCustomer.set(row.customerId, list);
  }
  const repeatGroups = [...byCustomer.values()]
    .map((list) => [...list].sort(byReference))
    .sort((a, b) => (a[0]?.reference ?? '').localeCompare(b[0]?.reference ?? ''));
  for (const list of repeatGroups) {
    if (list.length < count || !list.some(isOpen)) continue;
    flags.push({
      kind: 'REPEAT_CLAIMANT',
      claims: list.map(claimInfo), // the customer is deliberately not named on this screen
      reason: `One customer submitted ${list.length} claims in the last ${withinDays} days.`,
    });
  }

  // Rule 3: an estimate far above the middle value for its claim type.
  const { timesTypical, minClaimsOfType } = FLAG_RULES.highAmount;
  const amountsByType = new Map<string, number[]>();
  for (const row of rows) {
    if (row.estimatedLossGhs === null) continue;
    const list = amountsByType.get(row.claimType.code) ?? [];
    list.push(row.estimatedLossGhs);
    amountsByType.set(row.claimType.code, list);
  }
  for (const row of [...rows].sort(byReference)) {
    const amounts = amountsByType.get(row.claimType.code) ?? [];
    if (row.estimatedLossGhs === null || !isOpen(row) || amounts.length < minClaimsOfType) continue;
    const typical = median(amounts);
    if (typical <= 0 || row.estimatedLossGhs < typical * timesTypical) continue;
    flags.push({
      kind: 'HIGH_AMOUNT',
      claims: [claimInfo(row)],
      reason: `The estimate of ${ghs(row.estimatedLossGhs)} is ${oneDecimal(
        row.estimatedLossGhs / typical,
      )} times the typical ${ghs(typical)} for ${row.claimType.name}.`,
    });
  }

  // Rule 4: reported a long time after the incident.
  for (const row of [...rows].sort(byReference)) {
    if (!isOpen(row) || !row.incidentDate || !row.submittedAt) continue;
    const gap = wholeDays(row.incidentDate, row.submittedAt);
    if (gap < FLAG_RULES.lateReportDays) continue;
    flags.push({
      kind: 'LATE_REPORT',
      claims: [claimInfo(row)],
      reason: `Submitted ${dayWord(gap)} after the incident.`,
    });
  }

  return flags.sort((a, b) => FLAG_ORDER.indexOf(a.kind) - FLAG_ORDER.indexOf(b.kind));
}

// ------------------------------------------------------------
// SECTION 6: Putting it together
// ------------------------------------------------------------
export function buildInsights(
  rows: InsightClaimRow[],
  events: InsightEvent[],
  now: Date,
): InsightsSummary {
  const stages = buildStages(rows, events, now);

  const slowest = stages
    .filter((stage) => stage.completedStays >= MIN_SAMPLE && stage.avgStayDays !== null)
    .sort((a, b) => (b.avgStayDays ?? 0) - (a.avgStayDays ?? 0))[0];
  const longestWaiting = stages
    .filter((stage) => stage.waitingNow > 0)
    .sort((a, b) => b.longestWaitDays - a.longestWaitDays)[0];

  const flags = buildFlags(rows, now);
  return {
    generatedAt: now.toISOString(),
    minSample: MIN_SAMPLE,
    stages,
    slowestStage: slowest?.status ?? null,
    longestWaitingStage: longestWaiting?.status ?? null,
    flags: {
      rules: FLAG_RULES,
      total: flags.length,
      byKind: FLAG_ORDER.map((kind) => ({
        kind,
        label: FLAG_LABELS[kind],
        count: flags.filter((flag) => flag.kind === kind).length,
      })),
      items: flags.slice(0, FLAG_LIST_SIZE),
    },
  };
}
