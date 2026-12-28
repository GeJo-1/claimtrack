/**
 * ============================================================
 * FILE: shared/src/schemas/settings.ts
 * PURPOSE: The rules and shapes for the administrator's "Settings" page: the NIC deadline rules and the list
 *   of public holidays that do not count as working days.
 * USED BY: the server (to reject bad requests and build replies) and the Settings page.
 * HOW IT WORKS (plain English): 1) the deadline rules are whole numbers of days (at most MAX_SLA_DAYS), a
 *   choice of working or calendar days for the discharge voucher, and the weekdays that count as working days
 *   (at least one) 2) "red" can never start earlier than "amber", so red may not be a bigger number of days
 *   than amber 3) a holiday is a real calendar date between 2020 and 2099 plus a name; two holidays cannot
 *   share a date 4) the reply always carries the rules in force, the built-in defaults (so the page can offer
 *   "Restore the defaults") and the whole holiday list, so the screen can redraw at once.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, rules and holidays configurable; Section 8 (settings page)
 * ============================================================
 */

import { z } from 'zod';
import type { SlaRules } from '../slaRules';

// ------------------------------------------------------------
// SECTION 1: Limits
// ------------------------------------------------------------
/** The most days any one rule may hold. The server reads stored rules with the same limit. */
export const MAX_SLA_DAYS = 60;
export const HOLIDAY_NAME_MAX = 80;
export const HOLIDAY_FIRST_DATE = '2020-01-01';
export const HOLIDAY_LAST_DATE = '2099-12-31';

const WHOLE_NUMBER = 'Enter a whole number, for example 3.';

const days = (min: number) =>
  z
    .number({ message: WHOLE_NUMBER })
    .int(WHOLE_NUMBER)
    .min(min, `Enter ${min} or more.`)
    .max(MAX_SLA_DAYS, `Enter ${MAX_SLA_DAYS} or fewer.`);

// ------------------------------------------------------------
// SECTION 2: The deadline rules
// ------------------------------------------------------------
export const slaRulesSchema = z
  .object({
    dischargeVoucherDays: days(1),
    dischargeVoucherDayType: z.enum(['working', 'calendar'], {
      message: 'Choose working days or calendar days.',
    }),
    paymentWorkingDays: days(1),
    amberWhenDaysLeft: days(0),
    redWhenDaysLeft: days(0),
    workingWeekdays: z
      .array(z.number().int().min(1).max(7), { message: 'Choose the working days.' })
      .min(1, 'Choose at least one working day.')
      .max(7)
      .refine((list) => new Set(list).size === list.length, 'Each day can be chosen only once.'),
  })
  .superRefine((rules, context) => {
    if (rules.redWhenDaysLeft > rules.amberWhenDaysLeft) {
      context.addIssue({
        code: 'custom',
        path: ['redWhenDaysLeft'],
        message:
          'Red cannot start earlier than amber. Enter a number no bigger than the amber one.',
      });
    }
  });
export type SlaRulesInput = z.infer<typeof slaRulesSchema>;

// ------------------------------------------------------------
// SECTION 3: Public holidays
// ------------------------------------------------------------
const isRealDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const moment = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(moment.getTime()) && moment.toISOString().slice(0, 10) === value;
};

export const holidaySchema = z.object({
  date: z
    .string({ message: 'Choose a date.' })
    .refine(isRealDate, 'Choose a date.')
    .refine(
      (value) => value >= HOLIDAY_FIRST_DATE && value <= HOLIDAY_LAST_DATE,
      'Choose a date between 2020 and 2099.',
    ),
  name: z
    .string({ message: 'Enter a name.' })
    .trim()
    .min(2, 'Enter at least 2 characters.')
    .max(HOLIDAY_NAME_MAX, `Use at most ${HOLIDAY_NAME_MAX} characters.`),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export const holidayParamsSchema = z.object({ id: z.string().min(1).max(64) });

// ------------------------------------------------------------
// SECTION 4: What the page receives
// ------------------------------------------------------------
export type HolidayRow = {
  id: string;
  /** "2026-12-25". */
  date: string;
  name: string;
};

export type SettingsResponse = {
  /** The rules in force right now (the defaults, with any saved changes applied). */
  rules: SlaRules;
  /** The built-in defaults, so the page can offer to restore them. */
  defaults: SlaRules;
  /** Every public holiday, earliest first. */
  holidays: HolidayRow[];
};
