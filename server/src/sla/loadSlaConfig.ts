/**
 * ============================================================
 * FILE: server/src/sla/loadSlaConfig.ts
 * PURPOSE: Reads the current NIC deadline rules and the public-holiday list from the database.
 * USED BY: server/src/routes/staff.ts
 * HOW IT WORKS (plain English): 1) the rules start from the defaults in shared/src/slaRules.ts
 *   2) if the administrator has saved their own values (setting "sla.rules"), each VALID value
 *   replaces its default; a wrong or missing value is ignored, so a typo can never break the
 *   clock 3) public holidays come from the PublicHoliday table and are returned as plain dates.
 *   4) it is read on each request, so a change in settings applies straight away.
 * RELATED REQUIREMENT: Section 5.6 (1) rules configurable in one place; Section 8 (settings page)
 * ============================================================
 */

import { DEFAULT_SLA_RULES, type SlaRules } from '@claimtrack/shared';
import { prisma } from '../db/prisma';
import type { HolidaySet } from './slaClock';

/** The name under which the administrator's rule changes are stored. */
export const SLA_SETTING_KEY = 'sla.rules';

const isCount = (value: unknown, min: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= 60;

/** Starts from the defaults and lets each valid stored value win. Pure, so it can be tested alone. */
export function mergeSlaRules(stored: unknown): SlaRules {
  const rules: SlaRules = {
    ...DEFAULT_SLA_RULES,
    workingWeekdays: [...DEFAULT_SLA_RULES.workingWeekdays],
  };
  if (typeof stored !== 'object' || stored === null) return rules;
  const value = stored as Record<string, unknown>;

  if (isCount(value.dischargeVoucherDays, 1))
    rules.dischargeVoucherDays = value.dischargeVoucherDays;
  if (value.dischargeVoucherDayType === 'working' || value.dischargeVoucherDayType === 'calendar')
    rules.dischargeVoucherDayType = value.dischargeVoucherDayType;
  if (isCount(value.paymentWorkingDays, 1)) rules.paymentWorkingDays = value.paymentWorkingDays;
  if (isCount(value.amberWhenDaysLeft, 0)) rules.amberWhenDaysLeft = value.amberWhenDaysLeft;
  if (isCount(value.redWhenDaysLeft, 0)) rules.redWhenDaysLeft = value.redWhenDaysLeft;
  if (
    Array.isArray(value.workingWeekdays) &&
    value.workingWeekdays.length > 0 &&
    value.workingWeekdays.every((day) => Number.isInteger(day) && day >= 1 && day <= 7)
  )
    rules.workingWeekdays = [...new Set(value.workingWeekdays as number[])];

  // Red can never be "earlier" than amber: keep the order sensible whatever was stored.
  if (rules.redWhenDaysLeft > rules.amberWhenDaysLeft)
    rules.redWhenDaysLeft = rules.amberWhenDaysLeft;
  return rules;
}

/** The rules and holidays to use right now. */
export async function loadSlaConfig(): Promise<{ rules: SlaRules; holidays: HolidaySet }> {
  const [setting, days] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: SLA_SETTING_KEY }, select: { value: true } }),
    prisma.publicHoliday.findMany({ select: { date: true } }),
  ]);
  return {
    rules: mergeSlaRules(setting?.value),
    holidays: new Set(days.map((day) => day.date.toISOString().slice(0, 10))),
  };
}
