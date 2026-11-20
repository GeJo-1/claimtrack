/**
 * ============================================================
 * FILE: server/src/db/errors.ts
 * PURPOSE: Recognising database errors we expect and can handle.
 * USED BY: registration and claim submission.
 * HOW IT WORKS (plain English): the database reports "that value must be unique but already
 *   exists" with the code P2002. This helper answers yes or no to "is it that error?".
 * RELATED REQUIREMENT: Section 5.1 (safe handling of expected errors)
 * ============================================================
 */

/** True if the database refused a duplicate value. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'P2002'
  );
}
