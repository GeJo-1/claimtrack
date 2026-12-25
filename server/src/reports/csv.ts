/**
 * ============================================================
 * FILE: server/src/reports/csv.ts
 * PURPOSE: Turns rows of text into a CSV file that opens correctly in Excel, safely.
 * USED BY: the audit export (routes/audit.ts) and the claims register export (routes/staff.ts).
 * HOW IT WORKS (plain English): 1) a cell containing a comma, a quote or a line break is wrapped in
 *   quotes, and quotes inside it are doubled 2) a cell that STARTS with =, +, -, @, a tab or a
 *   carriage return would be run as a formula by Excel ("CSV injection"), so a single quote is put
 *   in front to make it plain text 3) the file starts with a byte-order mark so Excel reads accents
 *   and the cedi sign correctly 4) lines end with CRLF, as the CSV standard asks.
 * RELATED REQUIREMENT: Section 5.5 (reports and exports); Section 8 (security)
 * ============================================================
 */

const FORMULA_STARTS = ['=', '+', '-', '@', '\t', '\r'];

/** One cell, made safe. */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (text !== '' && FORMULA_STARTS.includes(text[0] ?? '')) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A whole file: the header row first, then the data rows. */
export function toCsv(
  header: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
