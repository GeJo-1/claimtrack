/**
 * ============================================================
 * FILE: server/src/sla/slaClock.ts
 * PURPOSE: Works out the NIC deadline clock of one claim: which deadline is running, when it is due,
 *   how many days are left and whether it is green, amber, red or overdue.
 * USED BY: server/src/routes/staff.ts (queue rows, claim workspace, dashboard, SLA monitor).
 * HOW IT WORKS (plain English): 1) two deadlines follow each other: first the customer must sign the
 *   discharge voucher within a few days of the insurer ADMITTING LIABILITY; then the insurer must PAY
 *   within a few working days of the voucher being signed 2) "working days" skip the weekdays that
 *   are not in the rules (weekends) and every public holiday in the list 3) the number of days left
 *   counts only those days, so a Friday deadline looks the same on Friday as it does on Monday 4) the
 *   colour comes from the rules: amber when 2 or fewer days remain, red when 1 or fewer, "overdue"
 *   after the due day 5) a claim with no running deadline (no liability yet, declined, or already
 *   paid) has no clock. Everything works on calendar DATES in UTC (which is Ghana time), so it never
 *   depends on the time of day or on the server's time zone. This file never touches the database.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock; configurable rules and holiday list
 * ============================================================
 */

import { DEFAULT_SLA_RULES, type SlaRules } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: What comes out
// ------------------------------------------------------------
export type SlaStage = 'DISCHARGE_VOUCHER' | 'PAYMENT';
export type SlaLevel = 'GREEN' | 'AMBER' | 'RED' | 'OVERDUE';

export type SlaClock = {
  stage: SlaStage;
  /** Plain words for the stage, for screens. */
  stageLabel: string;
  /** The day the clock started ("2026-12-18"). */
  startedOn: string;
  /** The last day on which the deadline is met ("2026-12-23"). */
  dueOn: string;
  /** Days left that count under the rules; 0 means "due today"; negative means overdue. */
  daysLeft: number;
  /** How many days the stage allows in total (used to draw how much of the time is gone). */
  totalDays: number;
  dayType: 'working' | 'calendar';
  level: SlaLevel;
};

export type SlaDates = {
  liabilityAdmittedAt: Date | null;
  dischargeVoucherSignedAt: Date | null;
  settlementRecordedAt: Date | null;
};

/** Holidays as "2026-12-25" text, so they compare exactly with a calendar date. */
export type HolidaySet = ReadonlySet<string>;

// ------------------------------------------------------------
// SECTION 2: Calendar helpers (dates only, always in UTC)
// ------------------------------------------------------------
const DAY_MS = 86_400_000;
/** A safety stop, so a mistaken rule (such as "no working days") can never loop forever. */
const MAX_SCAN_DAYS = 3650;

const startOfDay = (moment: Date): number =>
  Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth(), moment.getUTCDate());

const keyOf = (dayMs: number): string => new Date(dayMs).toISOString().slice(0, 10);

/** 1 = Monday ... 7 = Sunday. */
const isoWeekday = (dayMs: number): number => new Date(dayMs).getUTCDay() || 7;

/** Does this day count towards the deadline? */
function counts(
  dayMs: number,
  dayType: SlaClock['dayType'],
  rules: SlaRules,
  holidays: HolidaySet,
): boolean {
  if (dayType === 'calendar') return true;
  return rules.workingWeekdays.includes(isoWeekday(dayMs)) && !holidays.has(keyOf(dayMs));
}

/** The date reached after counting `amount` counting days after `startMs`. */
function addCountingDays(
  startMs: number,
  amount: number,
  dayType: SlaClock['dayType'],
  rules: SlaRules,
  holidays: HolidaySet,
): number {
  let current = startMs;
  let remaining = amount;
  for (let scanned = 0; remaining > 0 && scanned < MAX_SCAN_DAYS; scanned += 1) {
    current += DAY_MS;
    if (counts(current, dayType, rules, holidays)) remaining -= 1;
  }
  return current;
}

/** Counting days from `fromMs` (not included) to `toMs` (included); negative when `toMs` is earlier. */
function countingDaysBetween(
  fromMs: number,
  toMs: number,
  dayType: SlaClock['dayType'],
  rules: SlaRules,
  holidays: HolidaySet,
): number {
  const forward = toMs >= fromMs;
  const [low, high] = forward ? [fromMs, toMs] : [toMs, fromMs];
  let total = 0;
  for (
    let day = low + DAY_MS, scanned = 0;
    day <= high && scanned < MAX_SCAN_DAYS;
    day += DAY_MS, scanned += 1
  ) {
    if (counts(day, dayType, rules, holidays)) total += 1;
  }
  return forward ? total : -total;
}

// ------------------------------------------------------------
// SECTION 3: Colour from days left
// ------------------------------------------------------------
export function levelFor(daysLeft: number, rules: SlaRules): SlaLevel {
  if (daysLeft < 0) return 'OVERDUE';
  if (daysLeft <= rules.redWhenDaysLeft) return 'RED';
  if (daysLeft <= rules.amberWhenDaysLeft) return 'AMBER';
  return 'GREEN';
}

// ------------------------------------------------------------
// SECTION 4: The clock for one claim
// ------------------------------------------------------------
/** Takes a claim's three key dates, the rules, the holiday list and "now"; returns its clock or null. */
export function computeSla(
  dates: SlaDates,
  now: Date,
  rules: SlaRules = DEFAULT_SLA_RULES,
  holidays: HolidaySet = new Set(),
): SlaClock | null {
  if (dates.settlementRecordedAt || !dates.liabilityAdmittedAt) return null;

  const voucherPending = dates.dischargeVoucherSignedAt === null;
  const stage: SlaStage = voucherPending ? 'DISCHARGE_VOUCHER' : 'PAYMENT';
  const startedAt = voucherPending ? dates.liabilityAdmittedAt : dates.dischargeVoucherSignedAt;
  if (!startedAt) return null;

  const dayType: SlaClock['dayType'] = voucherPending ? rules.dischargeVoucherDayType : 'working';
  const totalDays = voucherPending ? rules.dischargeVoucherDays : rules.paymentWorkingDays;

  const startMs = startOfDay(startedAt);
  const dueMs = addCountingDays(startMs, totalDays, dayType, rules, holidays);
  const daysLeft = countingDaysBetween(startOfDay(now), dueMs, dayType, rules, holidays);

  return {
    stage,
    stageLabel: voucherPending ? 'Discharge voucher to be signed' : 'Payment to be made',
    startedOn: keyOf(startMs),
    dueOn: keyOf(dueMs),
    daysLeft,
    totalDays,
    dayType,
    level: levelFor(daysLeft, rules),
  };
}

/** True for the colours that need a person's eyes: amber, red and overdue. */
export const isAtRisk = (clock: SlaClock | null): boolean =>
  clock !== null && clock.level !== 'GREEN';
