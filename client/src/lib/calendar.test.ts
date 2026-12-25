/**
 * ============================================================
 * FILE: client/src/lib/calendar.test.ts
 * PURPOSE: Proves the calendar's date arithmetic: reading dates, month grids, moving by days and months, and words.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): checks dates worked out by hand: that impossible dates are refused, that
 *   December 2026 starts on a Tuesday, that a month grid is always six full Monday-first weeks, that
 *   moving across month and year ends and leap days behaves, and that the long and short wordings read well.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clampIso,
  daysInMonth,
  endOfWeek,
  FIRST_ISO,
  formatLong,
  formatShort,
  isoOfLocalDate,
  LAST_ISO,
  monthGrid,
  parseIso,
  startOfWeek,
  toIso,
  weekdayIndex,
} from './calendar';

describe('reading dates', () => {
  it('reads real days and refuses everything else', () => {
    expect(parseIso('2026-12-24')).toEqual({ year: 2026, month: 11, day: 24, iso: '2026-12-24' });
    expect(parseIso('2026-02-30')).toBeNull();
    expect(parseIso('2026-13-01')).toBeNull();
    expect(parseIso('24/12/2026')).toBeNull();
    expect(parseIso('')).toBeNull();
    expect(parseIso('0026-01-01')).toBeNull();
  });

  it('knows leap years', () => {
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(parseIso('2028-02-29')).not.toBeNull();
    expect(parseIso('2027-02-29')).toBeNull();
  });

  it('writes dates with leading zeros, and reads today from the local clock', () => {
    expect(toIso(2026, 0, 5)).toBe('2026-01-05');
    expect(isoOfLocalDate(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  });
});

describe('weeks', () => {
  it('counts Monday as the first day of the week', () => {
    expect(weekdayIndex('2026-12-21')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-24')).toBe(3); // Thursday
    expect(weekdayIndex('2026-12-27')).toBe(6); // Sunday
    expect(startOfWeek('2026-12-24')).toBe('2026-12-21');
    expect(endOfWeek('2026-12-24')).toBe('2026-12-27');
  });
});

describe('moving', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-24', 7)).toBe('2026-12-31');
  });

  it('keeps the day when it can, and uses the last day of a shorter month when it cannot', () => {
    expect(addMonths('2026-12-24', 1)).toBe('2027-01-24');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-03-15', -3)).toBe('2025-12-15');
    expect(addMonths('2026-12-24', 12)).toBe('2027-12-24');
  });

  it('never leaves the supported years or a tighter range', () => {
    expect(addDays(FIRST_ISO, -1)).toBe(FIRST_ISO);
    expect(addMonths(LAST_ISO, 1)).toBe(LAST_ISO);
    expect(clampIso('2026-01-01', '2026-06-01', '2026-06-30')).toBe('2026-06-01');
    expect(clampIso('2026-12-01', '2026-06-01', '2026-06-30')).toBe('2026-06-30');
    expect(clampIso('2026-06-10', '2026-06-01', '2026-06-30')).toBe('2026-06-10');
  });
});

describe('monthGrid', () => {
  it('draws December 2026 as six Monday-first weeks starting on 30 November', () => {
    // 1 December 2026 is a Tuesday, so the first row starts on Monday 30 November.
    const grid = monthGrid(2026, 11);
    expect(grid).toHaveLength(6);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0]?.[0]).toEqual({ iso: '2026-11-30', day: 30, inMonth: false });
    expect(grid[0]?.[1]).toEqual({ iso: '2026-12-01', day: 1, inMonth: true });
    expect(grid[4]?.[3]).toEqual({ iso: '2026-12-31', day: 31, inMonth: true });
    expect(grid[5]?.[0]).toEqual({ iso: '2027-01-04', day: 4, inMonth: false });
  });

  it('starts the first row on the 1st when the month begins on a Monday', () => {
    // 1 June 2026 is a Monday.
    expect(monthGrid(2026, 5)[0]?.[0]).toEqual({ iso: '2026-06-01', day: 1, inMonth: true });
  });

  it('counts each day of the month exactly once as "in month"', () => {
    const inMonth = monthGrid(2028, 1)
      .flat()
      .filter((day) => day.inMonth);
    expect(inMonth).toHaveLength(29);
  });
});

describe('words', () => {
  it('writes the long form for screen readers and the short form for the box', () => {
    expect(formatLong('2026-12-24')).toBe('Thursday 24 December 2026');
    expect(formatLong('2026-12-01')).toBe('Tuesday 1 December 2026');
    expect(formatShort('2026-12-01')).toBe('1 Dec 2026');
    expect(formatShort('nonsense')).toBe('');
  });
});
