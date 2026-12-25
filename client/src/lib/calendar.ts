/**
 * ============================================================
 * FILE: client/src/lib/calendar.ts
 * PURPOSE: The date arithmetic behind ClaimTrack's own calendar: month grids, moving by days or months, and words.
 * USED BY: client/src/components/DatePicker.tsx (and its tests).
 * HOW IT WORKS (plain English): 1) a day is always the plain text "2026-12-24" (year-month-day), the
 *   same shape a date box and the server use, so there is no time of day and no time-zone shift to go
 *   wrong 2) all the sums use UTC calendar days internally, which have no daylight-saving surprises
 *   3) weeks start on Monday, as is usual in Ghana 4) the month and weekday names are written out here
 *   (not taken from the browser) so every screen and every test shows exactly the same words
 *   5) moving by months keeps the day when it can ("31 Jan" plus one month is "28 Feb", never "3 Mar").
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.3 (custom controls, nothing generic)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Names and limits
// ------------------------------------------------------------
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** The calendar will not go outside these years (the date sums are only trusted inside them). */
export const FIRST_ISO = '1900-01-01';
export const LAST_ISO = '2100-12-31';

// ------------------------------------------------------------
// SECTION 2: Reading and writing "2026-12-24"
// ------------------------------------------------------------
export type Ymd = { year: number; month: number; day: number };

const pad = (value: number, size = 2): string => String(value).padStart(size, '0');

/** Month is 0 to 11 here (0 = January), like JavaScript dates. */
export const toIso = (year: number, month: number, day: number): string =>
  `${pad(year, 4)}-${pad(month + 1)}-${pad(day)}`;

/** Reads "2026-12-24"; returns null for anything else, including days that do not exist ("2026-02-30"). */
export function parseIso(text: string): (Ymd & { iso: string }) | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month, day));
  if (
    year < 100 ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, iso: text };
}

const fromUtc = (date: Date): string =>
  toIso(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** Today's date on the person's own clock, as "2026-12-24". */
export const isoOfLocalDate = (date: Date): string =>
  toIso(date.getFullYear(), date.getMonth(), date.getDate());

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** 0 for Monday up to 6 for Sunday. */
export function weekdayIndex(iso: string): number {
  const parsed = parseIso(iso);
  if (!parsed) return 0;
  return (new Date(Date.UTC(parsed.year, parsed.month, parsed.day)).getUTCDay() + 6) % 7;
}

// ------------------------------------------------------------
// SECTION 3: Moving around
// ------------------------------------------------------------
/** Keeps a day inside the allowed range (the whole calendar range, or a tighter min and max). */
export function clampIso(iso: string, min: string = FIRST_ISO, max: string = LAST_ISO): string {
  if (iso < min) return min;
  if (iso > max) return max;
  return iso;
}

export function addDays(iso: string, amount: number): string {
  const parsed = parseIso(iso);
  if (!parsed) return iso;
  return clampIso(fromUtc(new Date(Date.UTC(parsed.year, parsed.month, parsed.day + amount))));
}

export function addMonths(iso: string, amount: number): string {
  const parsed = parseIso(iso);
  if (!parsed) return iso;
  const target = new Date(Date.UTC(parsed.year, parsed.month + amount, 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth();
  return clampIso(toIso(year, month, Math.min(parsed.day, daysInMonth(year, month))));
}

/** The Monday and the Sunday of the week a day is in. */
export const startOfWeek = (iso: string): string => addDays(iso, -weekdayIndex(iso));
export const endOfWeek = (iso: string): string => addDays(iso, 6 - weekdayIndex(iso));

// ------------------------------------------------------------
// SECTION 4: The grid for one month
// ------------------------------------------------------------
export type GridDay = { iso: string; day: number; inMonth: boolean };

/** Always six rows of seven days (Monday first), so the calendar never changes height between months. */
export function monthGrid(year: number, month: number): GridDay[][] {
  const first = toIso(year, month, 1);
  const gridStart = new Date(Date.UTC(year, month, 1 - weekdayIndex(first)));
  const rows: GridDay[][] = [];
  for (let row = 0; row < 6; row += 1) {
    const week: GridDay[] = [];
    for (let column = 0; column < 7; column += 1) {
      const date = new Date(
        Date.UTC(
          gridStart.getUTCFullYear(),
          gridStart.getUTCMonth(),
          gridStart.getUTCDate() + row * 7 + column,
        ),
      );
      week.push({
        iso: fromUtc(date),
        day: date.getUTCDate(),
        inMonth: date.getUTCMonth() === month && date.getUTCFullYear() === year,
      });
    }
    rows.push(week);
  }
  return rows;
}

// ------------------------------------------------------------
// SECTION 5: Words
// ------------------------------------------------------------
/** "Thursday 24 December 2026": for screen readers and the day buttons' labels. */
export function formatLong(iso: string): string {
  const parsed = parseIso(iso);
  if (!parsed) return '';
  return `${WEEKDAY_NAMES[weekdayIndex(iso)] ?? ''} ${parsed.day} ${MONTH_NAMES[parsed.month] ?? ''} ${parsed.year}`;
}

/** "24 Dec 2026": what the closed box shows. */
export function formatShort(iso: string): string {
  const parsed = parseIso(iso);
  if (!parsed) return '';
  return `${parsed.day} ${(MONTH_NAMES[parsed.month] ?? '').slice(0, 3)} ${parsed.year}`;
}
