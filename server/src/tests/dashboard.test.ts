/**
 * ============================================================
 * FILE: server/src/tests/dashboard.test.ts
 * PURPOSE: Proves the management dashboard figures are counted correctly and only the right people can see them.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): 1) the first group feeds a small, made-up list of claims to the counting
 *   code with a fixed "now" and checks every figure against numbers worked out by hand (totals, open,
 *   this week, average age, status, type, per day, ageing, workload and the "needs attention" reasons)
 *   2) the second group calls the real API: only supervisors and administrators are let in, and the
 *   figures must add up to each other (status counts add to the total, ageing adds to open claims,
 *   workload plus unassigned adds to open claims). They are never compared with fixed numbers,
 *   because other test files share the same database and add claims at the same time.
 * RELATED REQUIREMENT: Section 5.5 (dashboard totals match the records); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  ATTENTION_LIST_SIZE,
  buildDashboard,
  RECEIVED_CHART_DAYS,
  type DashboardClaimRow,
  type DashboardPerson,
  type DashboardSummary,
} from '../dashboard/buildDashboard';
import type { SlaClock } from '../sla/slaClock';
import { app, EMAILS, signIn } from './helpers';

// ------------------------------------------------------------
// SECTION 1: The counting, checked by hand
// ------------------------------------------------------------
const NOW = new Date('2026-12-23T12:00:00.000Z');
const ago = (days: number, hours = 0): Date =>
  new Date(NOW.getTime() - days * 86_400_000 - hours * 3_600_000);

const MOTOR = { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage' };
const FIRE = { code: 'FIRE', name: 'Fire' };
const THEFT = { code: 'THEFT', name: 'Theft' };
const KOFI = { id: 'o1', firstName: 'Kofi', lastName: 'Asante' };
const AMA = { id: 'o2', firstName: 'Ama', lastName: 'Mensah' };

function claim(overrides: Partial<DashboardClaimRow> & { id: string }): DashboardClaimRow {
  return {
    reference: `CLM-${overrides.id}`,
    status: 'SUBMITTED',
    priority: 'NORMAL',
    submittedAt: ago(1),
    statusChangedAt: ago(1),
    claimType: MOTOR,
    assignedOfficer: null,
    sla: null,
    ...overrides,
  };
}

const ROWS: DashboardClaimRow[] = [
  claim({ id: 'r1', submittedAt: ago(5), statusChangedAt: ago(5) }), // unassigned for 5 days
  claim({
    id: 'r2',
    status: 'UNDER_REVIEW',
    submittedAt: ago(10),
    statusChangedAt: ago(8),
    assignedOfficer: KOFI,
  }), // stalled 8 days
  claim({
    id: 'r3',
    status: 'INFORMATION_REQUESTED',
    claimType: FIRE,
    submittedAt: ago(20),
    statusChangedAt: ago(12), // old, but waiting on the customer: not "stalled"
    assignedOfficer: KOFI,
  }),
  claim({
    id: 'r4',
    status: 'DECISION_PENDING',
    claimType: FIRE,
    priority: 'HIGH',
    assignedOfficer: AMA,
  }), // too young to flag
  claim({
    id: 'r5',
    status: 'CLOSED',
    claimType: THEFT,
    submittedAt: ago(40),
    statusChangedAt: ago(30),
    assignedOfficer: KOFI,
  }),
  claim({
    id: 'r6',
    status: 'DECLINED',
    claimType: THEFT,
    submittedAt: ago(0, 2),
    statusChangedAt: ago(0, 1),
    assignedOfficer: AMA,
  }),
  claim({
    id: 'r7',
    claimType: FIRE,
    priority: 'HIGH',
    submittedAt: ago(3),
    statusChangedAt: ago(3),
  }), // unassigned AND high priority
];

const PEOPLE: DashboardPerson[] = [
  { ...KOFI, role: 'CLAIMS_OFFICER', active: true },
  { ...AMA, role: 'SUPERVISOR', active: true },
  { id: 'o3', firstName: 'Yaw', lastName: 'Boateng', role: 'CLAIMS_OFFICER', active: true },
  { id: 'o4', firstName: 'Old', lastName: 'Timer', role: 'CLAIMS_OFFICER', active: false },
];

describe('buildDashboard', () => {
  const result = buildDashboard(ROWS, PEOPLE, NOW);

  it('counts the headline figures', () => {
    expect(result.kpis).toEqual({
      total: 7,
      open: 5, // r1, r2, r3, r4, r7
      newThisWeek: 4, // r1 (5 days), r4, r6, r7 (3 days)
      avgOpenAgeDays: 7.8, // (5 + 10 + 20 + 1 + 3) / 5
      unassigned: 2,
      awaitingDecision: 1,
      waitingOnCustomer: 1,
      atRisk: 0, // none of these made-up claims has a deadline running
    });
    expect(result.sla).toEqual({ green: 0, amber: 0, red: 0, overdue: 0 });
  });

  it('counts every status, in journey order, zeros included', () => {
    expect(result.byStatus.map((item) => item.status)).toEqual([
      'SUBMITTED',
      'UNDER_REVIEW',
      'INFORMATION_REQUESTED',
      'ASSESSMENT',
      'DECISION_PENDING',
      'APPROVED',
      'DECLINED',
      'SETTLEMENT_RECORDED',
      'CLOSED',
    ]);
    expect(result.byStatus.map((item) => item.count)).toEqual([2, 1, 1, 0, 1, 0, 1, 0, 1]);
  });

  it('counts types, biggest first, ties by name', () => {
    expect(result.byType).toEqual([
      { ...FIRE, count: 3 },
      { ...MOTOR, count: 2 },
      { ...THEFT, count: 2 },
    ]);
  });

  it('counts claims received per day for the last 30 days', () => {
    expect(result.receivedByDay).toHaveLength(RECEIVED_CHART_DAYS);
    expect(result.receivedByDay[0]?.date).toBe('2026-11-24');
    expect(result.receivedByDay[RECEIVED_CHART_DAYS - 1]).toEqual({ date: '2026-12-23', count: 1 }); // r6
    // r5 was 40 days ago, so it is outside the chart: 7 claims minus 1.
    expect(result.receivedByDay.reduce((sum, day) => sum + day.count, 0)).toBe(6);
  });

  it('groups open claims by age', () => {
    expect(result.ageing).toEqual([
      { key: '0-3', label: '0 to 3 days', count: 2 }, // r4 (1), r7 (3)
      { key: '4-7', label: '4 to 7 days', count: 1 }, // r1 (5)
      { key: '8-14', label: '8 to 14 days', count: 1 }, // r2 (10)
      { key: '15+', label: '15 days or more', count: 1 }, // r3 (20)
    ]);
  });

  it('shows open claims per active person, plus the unassigned pool', () => {
    expect(result.workload.people).toEqual([
      { id: 'o1', name: 'Kofi Asante', role: 'CLAIMS_OFFICER', openClaims: 2 },
      { id: 'o2', name: 'Ama Mensah', role: 'SUPERVISOR', openClaims: 1 },
      { id: 'o3', name: 'Yaw Boateng', role: 'CLAIMS_OFFICER', openClaims: 0 },
    ]); // the inactive person with no claims is left out
    expect(result.workload.unassigned).toBe(2);
  });

  it('lists claims that need attention, oldest first, with the reason in words', () => {
    expect(result.attention.rules).toEqual({
      unassignedDays: 2,
      stalledDays: 7,
      highPriorityDays: 3,
    });
    expect(result.attention.total).toBe(3);
    expect(result.attention.claims.map((item) => item.id)).toEqual(['r2', 'r1', 'r7']);
    expect(result.attention.claims[0]).toMatchObject({
      assignedTo: 'Kofi Asante',
      reasons: ['No movement for 8 days'],
    });
    expect(result.attention.claims[1]?.reasons).toEqual(['Unassigned for 5 days']);
    expect(result.attention.claims[2]?.reasons).toEqual([
      'Unassigned for 3 days',
      'High priority, 3 days old',
    ]);
  });

  it('counts NIC deadlines by colour and lists the ones at risk, even on an approved claim', () => {
    const clock = (
      level: SlaClock['level'],
      daysLeft: number,
      stage: SlaClock['stage'] = 'DISCHARGE_VOUCHER',
    ): SlaClock => ({
      stage,
      stageLabel: '',
      startedOn: '2026-12-18',
      dueOn: '2026-12-23',
      daysLeft,
      totalDays: 3,
      dayType: 'working',
      level,
    });
    const withClocks = buildDashboard(
      [
        claim({ id: 's1', status: 'UNDER_REVIEW', assignedOfficer: KOFI, sla: clock('GREEN', 3) }),
        claim({ id: 's2', status: 'DECLINED', assignedOfficer: KOFI, sla: clock('AMBER', 2) }),
        claim({
          id: 's3',
          status: 'CLOSED',
          assignedOfficer: KOFI,
          sla: clock('RED', 0, 'PAYMENT'),
        }),
        claim({ id: 's4', status: 'CLOSED', assignedOfficer: KOFI, sla: clock('OVERDUE', -2) }),
      ],
      PEOPLE,
      NOW,
    );
    expect(withClocks.sla).toEqual({ green: 1, amber: 1, red: 1, overdue: 1 });
    expect(withClocks.kpis.atRisk).toBe(3);

    const reasons = Object.fromEntries(
      withClocks.attention.claims.map((item) => [item.id, item.reasons]),
    );
    expect(reasons.s2).toEqual(['Discharge voucher deadline in 2 days']);
    expect(reasons.s3).toEqual(['Payment deadline is today']);
    expect(reasons.s4).toEqual(['Discharge voucher deadline overdue by 2 days']);
    expect(reasons.s1).toBeUndefined(); // green: nothing to flag
  });

  it('copes with nothing at all', () => {
    const empty = buildDashboard([], [], NOW);
    expect(empty.kpis).toMatchObject({ total: 0, open: 0, avgOpenAgeDays: null });
    expect(empty.attention).toMatchObject({ total: 0, claims: [] });
  });

  it('keeps a holder who is missing from the staff list, so totals still add up', () => {
    const odd = buildDashboard(
      [
        claim({
          id: 'x1',
          assignedOfficer: { id: 'ghost', firstName: 'Gone', lastName: 'Person' },
        }),
      ],
      [],
      NOW,
    );
    expect(odd.workload.people).toEqual([
      { id: 'ghost', name: 'Gone Person', role: 'CLAIMS_OFFICER', openClaims: 1 },
    ]);
    expect(odd.workload.unassigned).toBe(0);
  });

  it('caps the attention list but still reports the full count', () => {
    const many = Array.from({ length: ATTENTION_LIST_SIZE + 3 }, (_, index) =>
      claim({ id: `m${index}`, submittedAt: ago(10 + index), statusChangedAt: ago(10 + index) }),
    );
    const capped = buildDashboard(many, [], NOW);
    expect(capped.attention.total).toBe(ATTENTION_LIST_SIZE + 3);
    expect(capped.attention.claims).toHaveLength(ATTENTION_LIST_SIZE);
  });
});

// ------------------------------------------------------------
// SECTION 2: The real API
// ------------------------------------------------------------
describe('GET /api/staff/dashboard', () => {
  it('is for supervisors and administrators only', async () => {
    expect((await request(app).get('/api/staff/dashboard')).status).toBe(401);

    const officer = await signIn(EMAILS.officer);
    expect((await officer.agent.get('/api/staff/dashboard')).status).toBe(403);

    for (const email of [EMAILS.supervisor, EMAILS.admin]) {
      const session = await signIn(email);
      expect((await session.agent.get('/api/staff/dashboard')).status, email).toBe(200);
    }
  });

  it('returns figures that add up to each other (one snapshot of the records)', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/staff/dashboard');
    const data = res.body as DashboardSummary;

    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    expect(data.kpis.total).toBeGreaterThan(0);
    expect(sum(data.byStatus.map((item) => item.count))).toBe(data.kpis.total);
    expect(sum(data.byType.map((item) => item.count))).toBe(data.kpis.total);
    expect(sum(data.ageing.map((item) => item.count))).toBe(data.kpis.open);
    expect(
      sum(data.workload.people.map((person) => person.openClaims)) + data.workload.unassigned,
    ).toBe(data.kpis.open);
    expect(data.workload.unassigned).toBe(data.kpis.unassigned);
    expect(data.receivedByDay).toHaveLength(RECEIVED_CHART_DAYS);
    expect(data.kpis.open).toBeLessThanOrEqual(data.kpis.total);
    expect(data.kpis.newThisWeek).toBeLessThanOrEqual(data.kpis.total);
  });

  it("never includes a customer's contact details or password data", async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/staff/dashboard');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|"email"|"phone"/i);
  });
});

// ------------------------------------------------------------
// SECTION 3: The SLA monitor and the deadline clock on the other screens
// ------------------------------------------------------------
describe('NIC deadline clock in the API', () => {
  it('lists running deadlines, nearest first, for supervisors and administrators only', async () => {
    expect((await request(app).get('/api/staff/sla')).status).toBe(401);
    const officer = await signIn(EMAILS.officer);
    expect((await officer.agent.get('/api/staff/sla')).status).toBe(403);

    const admin = await signIn(EMAILS.admin);
    expect((await admin.agent.get('/api/staff/sla')).status).toBe(200);

    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/staff/sla');
    expect(res.status).toBe(200);

    const claims = res.body.claims as { id: string; sla: SlaClock }[];
    const left = claims.map((item) => item.sla.daysLeft);
    expect(left).toEqual([...left].sort((a, b) => a - b));
    expect(
      claims.every((item) => ['GREEN', 'AMBER', 'RED', 'OVERDUE'].includes(item.sla.level)),
    ).toBe(true);
    expect(res.body.rules).toMatchObject({ dischargeVoucherDays: 3, paymentWorkingDays: 5 });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|"email"|"phone"|customer/i);
  });

  it('gives every queue row an "sla" answer and keeps the raw dates off it', async () => {
    const officer = await signIn(EMAILS.officer);
    const res = await officer.agent.get('/api/staff/claims?pageSize=100');
    const rows = res.body.claims as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).toHaveProperty('sla');
      expect(row).not.toHaveProperty('liabilityAdmittedAt');
      expect(row).not.toHaveProperty('settlementRecordedAt');
    }
  });

  it('puts the same clock on the claim workspace', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const sla = await supervisor.agent.get('/api/staff/sla');
    const first = (sla.body.claims as { id: string; sla: SlaClock }[])[0];
    if (!first) return; // the demo data has no running deadline: nothing more to compare
    const workspace = await supervisor.agent.get(`/api/staff/claims/${first.id}`);
    expect(workspace.body.claim.sla).toEqual(first.sla);
  });
});
