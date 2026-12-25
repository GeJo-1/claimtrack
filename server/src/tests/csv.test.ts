/**
 * ============================================================
 * FILE: server/src/tests/csv.test.ts
 * PURPOSE: Proves the CSV writer quotes awkward text correctly and blocks spreadsheet formula injection.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds single cells and whole tables to the writer and compares the exact
 *   text it produces: commas, quotes and line breaks are wrapped safely; a cell that starts with =, +, -
 *   or @ is made plain text with a leading quote; the file starts with the byte-order mark Excel needs
 *   and lines end with CRLF.
 * RELATED REQUIREMENT: Section 5.5 (exports); Section 8 (security); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../reports/csv';

describe('csvCell', () => {
  it('leaves ordinary text alone and writes empty for missing values', () => {
    expect(csvCell('Fire')).toBe('Fire');
    expect(csvCell(42)).toBe('42');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });

  it('wraps cells with commas, quotes or line breaks, and doubles inner quotes', () => {
    expect(csvCell('Motor, own damage')).toBe('"Motor, own damage"');
    expect(csvCell('He said "no"')).toBe('"He said ""no"""');
    expect(csvCell('line one\nline two')).toBe('"line one\nline two"');
  });

  it('turns anything a spreadsheet would run as a formula into plain text', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+233241234567')).toBe("'+233241234567");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('\tTabbed')).toBe("'\tTabbed");
  });

  it('applies both protections together', () => {
    expect(csvCell('=1,2')).toBe('"\'=1,2"');
  });
});

describe('toCsv', () => {
  it('writes the byte-order mark, the header, the rows, and CRLF line ends', () => {
    const file = toCsv(
      ['A', 'B'],
      [
        ['one', 2],
        ['x,y', null],
      ],
    );
    expect(file).toBe('\uFEFFA,B\r\none,2\r\n"x,y",\r\n');
  });

  it('writes just the header when there are no rows', () => {
    expect(toCsv(['A'], [])).toBe('\uFEFFA\r\n');
  });
});
