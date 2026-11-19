/**
 * ============================================================
 * FILE: shared/src/claimReference.ts
 * PURPOSE: The format of a claim reference number, such as CLM-2026-000123.
 * USED BY: the server when a claim is submitted; the website when showing or checking a reference.
 * HOW IT WORKS (plain English): "CLM", the year, and a six-digit running number that restarts each
 *   year. Drafts have no reference: it is given only at the moment of submission.
 * RELATED REQUIREMENT: Section 5.3 (claim reference numbers); Goal 1 (traceability)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Build and check
// ------------------------------------------------------------
export const CLAIM_REFERENCE_PATTERN = /^CLM-\d{4}-\d{6}$/;

/** Takes a year and that year's running number; returns the reference, for example CLM-2026-000042. */
export function formatClaimReference(year: number, sequence: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999)
    throw new Error(`Invalid reference year: ${year}`);
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) {
    throw new Error(`Invalid reference sequence: ${sequence}`);
  }
  return `CLM-${year}-${String(sequence).padStart(6, '0')}`;
}

/** True if the text has the shape of a claim reference. */
export function isClaimReference(value: string): boolean {
  return CLAIM_REFERENCE_PATTERN.test(value);
}
