/**
 * ============================================================
 * FILE: shared/src/schemas/settings.test.ts
 * PURPOSE: Proves the Settings page rules: sensible deadline numbers, red never earlier than amber, at least
 *   one working day, and real holiday dates with names.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds good and bad entries to the same checks the server and page use and
 *   looks at which field each message points to.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, configurable; Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_SLA_RULES } from '../slaRules';
import { fieldErrorsFromZod } from '../errors';
import { holidaySchema, MAX_SLA_DAYS, slaRulesSchema } from './settings';

describe('the deadline rules', () => {
  it('accepts the built-in defaults', () => {
    expect(slaRulesSchema.safeParse(DEFAULT_SLA_RULES).success).toBe(true);
  });

  it('refuses numbers that are not whole, too small or too large, naming the field', () => {
    const result = slaRulesSchema.safeParse({
      ...DEFAULT_SLA_RULES,
      dischargeVoucherDays: 0,
      paymentWorkingDays: 2.5,
      amberWhenDaysLeft: MAX_SLA_DAYS + 1,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = Object.keys(fieldErrorsFromZod(result.error));
      expect(fields).toEqual(
        expect.arrayContaining(['dischargeVoucherDays', 'paymentWorkingDays', 'amberWhenDaysLeft']),
      );
    }
  });

  it('does not let red start earlier than amber', () => {
    const result = slaRulesSchema.safeParse({
      ...DEFAULT_SLA_RULES,
      amberWhenDaysLeft: 1,
      redWhenDaysLeft: 3,
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrorsFromZod(result.error).redWhenDaysLeft?.[0]).toMatch(/amber/i);
  });

  it('needs at least one working day, each only once, and only real weekdays', () => {
    for (const workingWeekdays of [[], [1, 1], [0], [8]]) {
      expect(slaRulesSchema.safeParse({ ...DEFAULT_SLA_RULES, workingWeekdays }).success).toBe(
        false,
      );
    }
    expect(
      slaRulesSchema.safeParse({ ...DEFAULT_SLA_RULES, workingWeekdays: [1, 2, 3, 4, 5, 6] })
        .success,
    ).toBe(true);
  });

  it('refuses an unknown kind of day', () => {
    const result = slaRulesSchema.safeParse({
      ...DEFAULT_SLA_RULES,
      dischargeVoucherDayType: 'lunar',
    });
    expect(result.success).toBe(false);
  });
});

describe('a public holiday', () => {
  it('accepts a real date and a name, and tidies the name', () => {
    const result = holidaySchema.safeParse({ date: '2027-01-01', name: '  New Year’s Day  ' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.name).toBe('New Year’s Day');
  });

  it('refuses dates that do not exist or are out of range', () => {
    for (const date of ['2027-02-30', '2027-13-01', 'tomorrow', '', '2019-12-31', '2100-01-01']) {
      expect(holidaySchema.safeParse({ date, name: 'Holiday' }).success, date).toBe(false);
    }
  });

  it('refuses a missing or one-letter name', () => {
    expect(holidaySchema.safeParse({ date: '2027-01-01', name: 'A' }).success).toBe(false);
    expect(holidaySchema.safeParse({ date: '2027-01-01' }).success).toBe(false);
  });
});
