/**
 * ============================================================
 * FILE: server/src/errors/AppError.ts
 * PURPOSE: A special error type for problems we EXPECT (wrong password, no permission, not found).
 * USED BY: every route and middleware; caught by middleware/errorHandler.ts.
 * HOW IT WORKS (plain English): 1) code anywhere can "throw" an AppError with a
 *   status number and a safe message 2) the error handler turns it into the standard
 *   JSON error 3) anything that is NOT an AppError is treated as a bug and the user
 *   only sees a generic message.
 * RELATED REQUIREMENT: Section 5.1 (secure error handling)
 * ============================================================
 */

import type { ErrorCode, FieldErrors } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: The error class
// ------------------------------------------------------------
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly fieldErrors?: FieldErrors;

  /** Takes an HTTP status, a code from the shared list, a safe message, and optional field errors. */
  constructor(status: number, code: ErrorCode, message: string, fieldErrors?: FieldErrors) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

// ------------------------------------------------------------
// SECTION 2: Shortcuts for the common cases
// What it does: one-line ways to create each kind of error.
// Why: keeps routes readable: `throw forbidden()`.
// ------------------------------------------------------------
export const unauthenticated = (message = 'Please sign in to continue.') =>
  new AppError(401, 'UNAUTHENTICATED', message);

export const forbidden = (message = 'You do not have permission to do that.') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'We could not find what you asked for.') =>
  new AppError(404, 'NOT_FOUND', message);

export const conflict = (message: string) => new AppError(409, 'CONFLICT', message);

export const invalidTransition = (message: string) =>
  new AppError(409, 'INVALID_TRANSITION', message);
