/**
 * ============================================================
 * FILE: server/src/tests/insights.test.ts
 * PURPOSE: Proves the bottleneck figures and the review flags are worked out correctly and shown only to the right people.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): 1) the first group feeds a small made-up set of claims and status changes
 *   to the analysis code with a fixed "now" and checks every figure against numbers worked out by hand
 *   (how long finished stays took, how long claims are waiting now, which stage is slowest, and each of
 *   the four flag rules, including that closed claims alone never raise a flag)
 *   2) the second group calls the real API: only supervisors and administrators may ask, and the answer
 *   contains no customer names or contact details. It checks the shape, not fixed numbers, because other
 *   test files share the same database.
 * RELATED REQUIREMENT: Section 5.5 (bottleneck view, duplicate and anomaly flags); Section 9 (tests)
 * ============================================================
 */

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  buildInsights,
  FLAG_RULES,
  MIN_SAMPLE,
  STAGES,
  type InsightClaimRow,
  type InsightEvent,
  type InsightsSummary,
} from '../insights/buildInsights';
import { app, EMAILS, signIn } from './helpers';

// ------------------------------------------------------------
// SECTION 1: The analysis, checked by hand
// ------------------------------------------------------------
const NOW = new Date('2026-12-23T12:00:00.000Z');
const at = (iso: string): Date => new Date(`${iso}T12:00:00.000Z`);
const MOTOR = { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage' };

function claim(
  overrides: Partial<InsightClaimRow> & Pick<InsightClaimRow, 'id' | 'reference'>,
): InsightClaimRow {
  return {
    status: 'SUBMITTED',
    submittedAt: at('2026-12-01'),
    statusChangedAt: at('2026-12-01'),
    incidentDate: new Date('2026-11-01T00:00:00.000Z'),
    policyNumber: null,
    vehicleRegistration: null,
    estimatedLossGhs: 1000,
    customerId: overrides.id,
    claimType: MOTOR,
    ...overrides,
  };
}

const event = (claimId: string, toStatus: InsightEvent['toStatus'], iso: string): InsightEvent => ({
  claimId,
  toStatus,
  createdAt: at(iso),
});

// Open claims: a1 and a2 (same policy and incident day, same customer as a3), a3 (large, late).
// Finished claims: a4, a5, a6 (they provide the finished stays).
const ROWS: InsightClaimRow[] = [
  claim({
    id: 'a1',
    reference: 'CLM-2026-000001',
    statusChangedAt: at('2026-12-20'),
    submittedAt: at('2026-12-20'),
    incidentDate: new Date('2026-12-10T00:00:00.000Z'),
    policyNumber: 'MTR-1',
    vehicleRegistration: 'GR 1234-20',
    customerId: 'u9',
  }),
  claim({
    id: 'a2',
    reference: 'CLM-2026-000002',
    statusChangedAt: at('2026-12-15'),
    submittedAt: at('2026-12-15'),
    incidentDate: new Date('2026-12-10T00:00:00.000Z'),
    policyNumber: 'mtr 1',
    vehicleRegistration: 'gr123420',
    estimatedLossGhs: 1200,
    customerId: 'u9',
  }),
  claim({
    id: 'a3',
    reference: 'CLM-2026-000003',
    status: 'INFORMATION_REQUESTED',
    statusChangedAt: at('2026-12-21'),
    submittedAt: at('2026-12-18'),
    incidentDate: new Date('2026-08-01T00:00:00.000Z'),
    estimatedLossGhs: 9000,
    customerId: 'u9',
  }),
  claim({
    id: 'a4',
    reference: 'CLM-2026-000004',
    status: 'CLOSED',
    submittedAt: at('2026-12-01'),
    incidentDate: new Date('2026-11-28T00:00:00.000Z'),
    estimatedLossGhs: 1100,
  }),
  claim({
    id: 'a5',
    reference: 'CLM-2026-000005',
    status: 'DECLINED',
    submittedAt: at('2026-11-20'),
    incidentDate: new Date('2026-11-18T00:00:00.000Z'),
  }),
  claim({
    id: 'a6',
    reference: 'CLM-2026-000006',
    status: 'CLOSED',
    submittedAt: at('2026-11-10'),
    incidentDate: new Date('2026-11-08T00:00:00.000Z'),
  }),
];

const EVENTS: InsightEvent[] = [
  // a4: SUBMITTED 2 days, UNDER_REVIEW 1 day, ASSESSMENT 6 days, then closed.
  event('a4', 'SUBMITTED', '2026-12-01'),
  event('a4', 'UNDER_REVIEW', '2026-12-03'),
  event('a4', 'ASSESSMENT', '2026-12-04'),
  event('a4', 'CLOSED', '2026-12-10'),
  // a5: SUBMITTED 4 days, UNDER_REVIEW 1 day, then declined.
  event('a5', 'SUBMITTED', '2026-11-20'),
  event('a5', 'UNDER_REVIEW', '2026-11-24'),
  event('a5', 'DECLINED', '2026-11-25'),
  // a6: SUBMITTED 6 days, UNDER_REVIEW 1 day, ASSESSMENT 13 days, then closed.
  event('a6', 'SUBMITTED', '2026-11-10'),
  event('a6', 'UNDER_REVIEW', '2026-11-16'),
  event('a6', 'ASSESSMENT', '2026-11-17'),
  event('a6', 'CLOSED', '2026-11-30'),
  // The open claims: their latest stay has not finished, so it is not counted as a finished stay.
  event('a1', 'SUBMITTED', '2026-12-20'),
  event('a2', 'SUBMITTED', '2026-12-15'),
  event('a3', 'INFORMATION_REQUESTED', '2026-12-21'),
  // Given out of order on purpose: the code must sort them by time itself.
];

const summary = buildInsights(ROWS, [...EVENTS].reverse(), NOW);
const stage = (status: string) => {
  const found = summary.stages.find((item) => item.status === status);
  if (!found) throw new Error(`No stage ${status}`);
  return found;
};

describe('bottlenecks', () => {
  it('lists every stage in the order of a claim journey, with who holds the claim', () => {
    expect(summary.stages.map((item) => item.status)).toEqual(STAGES.map((item) => item.status));
    expect(stage('INFORMATION_REQUESTED')).toMatchObject({ holder: 'Customer', teamOwned: false });
    expect(stage('DECISION_PENDING')).toMatchObject({ holder: 'Supervisor', teamOwned: true });
  });

  it('averages finished stays only', () => {
    // SUBMITTED stays: 2, 4 and 6 days.
    expect(stage('SUBMITTED')).toMatchObject({
      completedStays: 3,
      avgStayDays: 4,
      longestStayDays: 6,
    });
    // UNDER_REVIEW stays: 1, 1 and 1 day.
    expect(stage('UNDER_REVIEW')).toMatchObject({
      completedStays: 3,
      avgStayDays: 1,
      longestStayDays: 1,
    });
    // ASSESSMENT stays: 6 and 13 days.
    expect(stage('ASSESSMENT')).toMatchObject({
      completedStays: 2,
      avgStayDays: 9.5,
      longestStayDays: 13,
    });
    // Nothing has finished a stay in these.
    expect(stage('DECISION_PENDING')).toMatchObject({
      completedStays: 0,
      avgStayDays: null,
      longestStayDays: null,
    });
  });

  it('counts how long open claims have waited right now', () => {
    // a1 waited 3 whole days (20 to 23 Dec) and a2 waited 8 (15 to 23 Dec).
    expect(stage('SUBMITTED')).toMatchObject({ waitingNow: 2, longestWaitDays: 8 });
    expect(stage('INFORMATION_REQUESTED')).toMatchObject({ waitingNow: 1, longestWaitDays: 2 });
    expect(stage('ASSESSMENT')).toMatchObject({ waitingNow: 0, longestWaitDays: 0 });
  });

  it('names the slowest stage only when enough finished stays back it up', () => {
    // ASSESSMENT averages longer (9.5) but has only 2 stays, below the minimum of 3.
    expect(MIN_SAMPLE).toBe(3);
    expect(summary.slowestStage).toBe('SUBMITTED');
    expect(summary.longestWaitingStage).toBe('SUBMITTED');
  });

  it('has no slowest or longest-waiting stage when there is no data', () => {
    const empty = buildInsights([], [], NOW);
    expect(empty.slowestStage).toBeNull();
    expect(empty.longestWaitingStage).toBeNull();
    expect(empty.flags.total).toBe(0);
  });
});

describe('flags', () => {
  const kinds = summary.flags.items.map((item) => item.kind);

  it('raises one flag per rule for the made-up claims, and nothing else', () => {
    expect(kinds).toEqual(['POSSIBLE_DUPLICATE', 'REPEAT_CLAIMANT', 'HIGH_AMOUNT', 'LATE_REPORT']);
    expect(summary.flags.total).toBe(4);
    expect(summary.flags.byKind.map((item) => item.count)).toEqual([1, 1, 1, 1]);
  });

  it('matches duplicates ignoring case, spaces and dashes, and lists the pair once', () => {
    const duplicate = summary.flags.items.find((item) => item.kind === 'POSSIBLE_DUPLICATE');
    expect(duplicate?.claims.map((item) => item.reference)).toEqual([
      'CLM-2026-000001',
      'CLM-2026-000002',
    ]);
    // The policy and the vehicle both match the same two claims: still one flag.
    expect(duplicate?.reason).toBe(
      '2 claims share policy MTR-1 and the incident date 10 Dec 2026.',
    );
  });

  it('flags three claims from one customer within the window, without naming the customer', () => {
    const repeat = summary.flags.items.find((item) => item.kind === 'REPEAT_CLAIMANT');
    expect(repeat?.claims.map((item) => item.id)).toEqual(['a1', 'a2', 'a3']);
    expect(repeat?.reason).toBe(
      `One customer submitted 3 claims in the last ${FLAG_RULES.repeatClaims.withinDays} days.`,
    );
    expect(JSON.stringify(summary)).not.toContain('u9');
  });

  it('flags an estimate far above the typical one for its type', () => {
    // Estimates: 1000, 1200, 9000, 1100, 1000, 1000. The middle value is 1,050; 9000 / 1050 = 8.57.
    const high = summary.flags.items.find((item) => item.kind === 'HIGH_AMOUNT');
    expect(high?.claims[0]?.id).toBe('a3');
    expect(high?.reason).toBe(
      'The estimate of GHS 9,000.00 is 8.6 times the typical GHS 1,050.00 for Motor: own damage.',
    );
  });

  it('flags a claim submitted long after the incident', () => {
    // 1 Aug to 18 Dec 2026 is 139 days.
    const late = summary.flags.items.find((item) => item.kind === 'LATE_REPORT');
    expect(late?.claims[0]?.id).toBe('a3');
    expect(late?.reason).toBe('Submitted 139 days after the incident.');
  });

  it('never flags claims that are already finished', () => {
    const finishedOnly = ROWS.filter((row) => ['a4', 'a5', 'a6'].includes(row.id)).map((row) => ({
      ...row,
      // Make them look suspicious on purpose: same policy and day, huge estimate, late report.
      policyNumber: 'SAME-1',
      incidentDate: new Date('2026-01-01T00:00:00.000Z'),
      estimatedLossGhs: 90_000,
    }));
    expect(buildInsights(finishedOnly, [], NOW).flags.total).toBe(0);
  });

  it('needs enough claims of a type before it calls an estimate unusual', () => {
    const few = ROWS.filter((row) => ['a1', 'a3'].includes(row.id));
    expect(
      buildInsights(few, [], NOW).flags.items.some((item) => item.kind === 'HIGH_AMOUNT'),
    ).toBe(false);
  });
});

// ------------------------------------------------------------
// SECTION 2: The API
// ------------------------------------------------------------
describe('GET /api/staff/insights', () => {
  it('lets supervisors and administrators in, and keeps everyone else out', async () => {
    expect((await request(app).get('/api/staff/insights')).status).toBe(401);
    const officer = await signIn(EMAILS.officer);
    expect((await officer.agent.get('/api/staff/insights')).status).toBe(403);
    const admin = await signIn(EMAILS.admin);
    expect((await admin.agent.get('/api/staff/insights')).status).toBe(200);
  });

  it('returns every stage and flag counts that add up, with no personal details', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/staff/insights');
    expect(res.status).toBe(200);

    const body = res.body as InsightsSummary;
    expect(body.stages.map((item) => item.status)).toEqual(STAGES.map((item) => item.status));
    const counted = body.flags.byKind.reduce((sum, item) => sum + item.count, 0);
    expect(counted).toBe(body.flags.total);
    expect(body.flags.items.length).toBeLessThanOrEqual(body.flags.total);
    for (const item of body.stages) {
      expect(item.waitingNow).toBeGreaterThanOrEqual(0);
      if (item.waitingNow === 0) expect(item.longestWaitDays).toBe(0);
    }
    expect(JSON.stringify(res.body)).not.toMatch(
      /passwordHash|"email"|"phone"|firstName|lastName|customerId/,
    );
  });
});
