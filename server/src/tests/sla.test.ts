/**
 * ============================================================
 * FILE: server/src/tests/sla.test.ts
 * PURPOSE: Proves the NIC deadline clock: due dates, days left, colours, weekends, holidays and the rules loader.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): every case uses fixed dates in December 2026 (23 December is a Wednesday)
 *   and numbers worked out by hand. It checks: three working days after an admission, the colour at each
 *   step from green to overdue, that weekends and public holidays are skipped, calendar-day counting, the
 *   payment deadline after the voucher is signed, claims that have no clock, a mistaken rule that cannot
 *   hang the program, and that stored rule changes are accepted only when they are valid.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock; Section 9 (tests)
 * ============================================================
 */

import { DEFAULT_SLA_RULES } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { mergeSlaRules } from '../sla/loadSlaConfig';
import { computeSla, isAtRisk, levelFor } from '../sla/slaClock';

const at = (iso: string): Date => new Date(`${iso}T09:30:00.000Z`);
const NOTHING = { dischargeVoucherSignedAt: null, settlementRecordedAt: null };

describe('discharge voucher deadline (3 working days after liability is admitted)', () => {
  // Admitted on Friday 18 December: Monday 21, Tuesday 22 and Wednesday 23 are the three days.
  const admitted = { liabilityAdmittedAt: at('2026-12-18'), ...NOTHING };

  it('is due on the third working day, skipping the weekend', () => {
    const clock = computeSla(admitted, at('2026-12-18'));
    expect(clock).toMatchObject({
      stage: 'DISCHARGE_VOUCHER',
      startedOn: '2026-12-18',
      dueOn: '2026-12-23',
      totalDays: 3,
      dayType: 'working',
      daysLeft: 3,
      level: 'GREEN',
    });
  });

  it('turns amber, then red, then overdue as the days run out', () => {
    const steps: [string, number, string][] = [
      ['2026-12-19', 3, 'GREEN'], // Saturday: three working days still ahead
      ['2026-12-21', 2, 'AMBER'], // Monday
      ['2026-12-22', 1, 'RED'], // Tuesday
      ['2026-12-23', 0, 'RED'], // Wednesday: due today
      ['2026-12-24', -1, 'OVERDUE'], // Thursday
      ['2026-12-28', -3, 'OVERDUE'], // the following Monday (Thursday, Friday, Monday)
    ];
    for (const [day, daysLeft, level] of steps) {
      expect(computeSla(admitted, at(day)), day).toMatchObject({ daysLeft, level });
    }
  });

  it('skips public holidays', () => {
    // Admitted Thursday 24 December. Friday 25 and Monday 28 are holidays (made up for this test).
    const holidays = new Set(['2026-12-25', '2026-12-28']);
    const clock = computeSla(
      { liabilityAdmittedAt: at('2026-12-24'), ...NOTHING },
      at('2026-12-24'),
      DEFAULT_SLA_RULES,
      holidays,
    );
    // Counting days: Tue 29 (1), Wed 30 (2), Thu 31 (3).
    expect(clock).toMatchObject({ dueOn: '2026-12-31', daysLeft: 3 });
  });

  it('can count calendar days instead, when the rules say so', () => {
    const rules = { ...DEFAULT_SLA_RULES, dischargeVoucherDayType: 'calendar' as const };
    const clock = computeSla(admitted, at('2026-12-18'), rules);
    expect(clock).toMatchObject({ dueOn: '2026-12-21', dayType: 'calendar', daysLeft: 3 });
  });
});

describe('payment deadline (5 working days after the voucher is signed)', () => {
  it('starts when the voucher is signed', () => {
    const clock = computeSla(
      {
        liabilityAdmittedAt: at('2026-12-10'),
        dischargeVoucherSignedAt: at('2026-12-16'), // Wednesday
        settlementRecordedAt: null,
      },
      at('2026-12-21'),
    );
    // Counting days: Thu 17, Fri 18, Mon 21, Tue 22, Wed 23.
    expect(clock).toMatchObject({
      stage: 'PAYMENT',
      startedOn: '2026-12-16',
      dueOn: '2026-12-23',
      totalDays: 5,
      daysLeft: 2,
      level: 'AMBER',
    });
  });
});

describe('claims with no running clock', () => {
  it('has none before liability is admitted', () => {
    expect(computeSla({ liabilityAdmittedAt: null, ...NOTHING }, at('2026-12-23'))).toBeNull();
  });

  it('has none once payment has been recorded', () => {
    expect(
      computeSla(
        {
          liabilityAdmittedAt: at('2026-12-10'),
          dischargeVoucherSignedAt: at('2026-12-12'),
          settlementRecordedAt: at('2026-12-18'),
        },
        at('2026-12-23'),
      ),
    ).toBeNull();
  });
});

describe('safety and colours', () => {
  it('cannot loop forever when a rule leaves no working days', () => {
    const rules = { ...DEFAULT_SLA_RULES, workingWeekdays: [] };
    const clock = computeSla(
      { liabilityAdmittedAt: at('2026-12-18'), ...NOTHING },
      at('2026-12-18'),
      rules,
    );
    expect(clock).not.toBeNull(); // it answers (with a distant date) instead of hanging
  });

  it('names the colour from the rules', () => {
    expect(levelFor(5, DEFAULT_SLA_RULES)).toBe('GREEN');
    expect(levelFor(2, DEFAULT_SLA_RULES)).toBe('AMBER');
    expect(levelFor(1, DEFAULT_SLA_RULES)).toBe('RED');
    expect(levelFor(0, DEFAULT_SLA_RULES)).toBe('RED');
    expect(levelFor(-1, DEFAULT_SLA_RULES)).toBe('OVERDUE');
  });

  it('counts amber, red and overdue as at risk, and green or no clock as fine', () => {
    const base = {
      stage: 'PAYMENT',
      stageLabel: '',
      startedOn: '',
      dueOn: '',
      daysLeft: 0,
      totalDays: 5,
      dayType: 'working',
    } as const;
    expect(isAtRisk({ ...base, level: 'AMBER' })).toBe(true);
    expect(isAtRisk({ ...base, level: 'OVERDUE' })).toBe(true);
    expect(isAtRisk({ ...base, level: 'GREEN' })).toBe(false);
    expect(isAtRisk(null)).toBe(false);
  });
});

describe("mergeSlaRules (the administrator's stored changes)", () => {
  it('uses the defaults when nothing is stored', () => {
    expect(mergeSlaRules(undefined)).toEqual(DEFAULT_SLA_RULES);
    expect(mergeSlaRules(null)).toEqual(DEFAULT_SLA_RULES);
    expect(mergeSlaRules('nonsense')).toEqual(DEFAULT_SLA_RULES);
  });

  it('accepts valid values and ignores invalid ones one by one', () => {
    const merged = mergeSlaRules({
      dischargeVoucherDays: 4,
      dischargeVoucherDayType: 'calendar',
      paymentWorkingDays: -2, // invalid: ignored
      amberWhenDaysLeft: 'soon', // invalid: ignored
      workingWeekdays: [1, 2, 3, 4, 5, 6],
    });
    expect(merged).toMatchObject({
      dischargeVoucherDays: 4,
      dischargeVoucherDayType: 'calendar',
      paymentWorkingDays: DEFAULT_SLA_RULES.paymentWorkingDays,
      amberWhenDaysLeft: DEFAULT_SLA_RULES.amberWhenDaysLeft,
      workingWeekdays: [1, 2, 3, 4, 5, 6],
    });
  });

  it('rejects a weekday list with impossible days and keeps red from being earlier than amber', () => {
    expect(mergeSlaRules({ workingWeekdays: [1, 9] }).workingWeekdays).toEqual(
      DEFAULT_SLA_RULES.workingWeekdays,
    );
    const merged = mergeSlaRules({ amberWhenDaysLeft: 1, redWhenDaysLeft: 4 });
    expect(merged.redWhenDaysLeft).toBe(1);
  });
});
