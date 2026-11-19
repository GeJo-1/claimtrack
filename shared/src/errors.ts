/**
 * ============================================================
 * FILE: shared/src/errors.ts
 * PURPOSE: The single shape every API error takes, plus the list of error codes.
 * USED BY: the server error handler, and later the client (to show messages).
 * HOW IT WORKS (plain English): 1) every failure has a short machine-readable
 *   "code" and a human message 2) validation failures also list which FIELD
 *   was wrong 3) a request ID links the error to the server log.
 * RELATED REQUIREMENT: Section 5.1 (secure error handling); Section 9 (clear errors)
 * ============================================================
 */

import type { ZodError } from 'zod';

// ------------------------------------------------------------
// SECTION 1: Error codes
// What it does: the complete list of reasons the API can refuse a request.
// Why: a fixed list means the frontend and tests can rely on exact values.
// ------------------------------------------------------------
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_JSON',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'FORBIDDEN',
  'CSRF_FAILED',
  'NOT_FOUND',
  'CONFLICT',
  'INVALID_TRANSITION',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

// ------------------------------------------------------------
// SECTION 2: The error body
// ------------------------------------------------------------
/** Field name → list of messages, for example { email: ['Enter a valid email address.'] }. */
export type FieldErrors = Record<string, string[]>;

export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    message: string;
    fieldErrors?: FieldErrors;
    requestId?: string;
  };
};

// ------------------------------------------------------------
// SECTION 3: Turning a Zod error into field errors
// What it does: groups Zod's list of problems by field name.
// Why: the form can then show each message under the right input.
// ------------------------------------------------------------
/** Takes a Zod error; returns messages grouped by field ("_form" = not tied to one field). */
export function fieldErrorsFromZod(error: ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.map(String).join('.') || '_form';
    (result[field] ??= []).push(issue.message);
  }
  return result;
}
