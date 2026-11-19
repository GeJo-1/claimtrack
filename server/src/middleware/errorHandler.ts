/**
 * ============================================================
 * FILE: server/src/middleware/errorHandler.ts
 * PURPOSE: The last stop for every problem: turns it into the standard JSON error.
 * USED BY: server/src/app.ts (registered LAST).
 * HOW IT WORKS (plain English): 1) known problems (AppError) get their own status and message
 *   2) broken JSON and oversized bodies get friendly messages 3) anything else is a
 *   BUG: we log the details privately (with the request ID) and tell the user only
 *   "something went wrong".
 * RELATED REQUIREMENT: Section 5.1 (no stack traces or internals shown to users)
 * ============================================================
 */

import type { ApiErrorBody, ErrorCode, FieldErrors } from '@claimtrack/shared';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import { AppError } from '../errors/AppError';

// ------------------------------------------------------------
// SECTION 1: Sending the standard body
// ------------------------------------------------------------
function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  fieldErrors?: FieldErrors,
): void {
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
  const body: ApiErrorBody = { error: { code, message, fieldErrors, requestId } };
  res.status(status).json(body);
}

// ------------------------------------------------------------
// SECTION 2: Unknown /api routes
// ------------------------------------------------------------
export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, 'NOT_FOUND', 'That API route does not exist.');
};

// ------------------------------------------------------------
// SECTION 3: Every other error
// ------------------------------------------------------------
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  // If a response has already started, Express must handle it.
  if (res.headersSent) return next(error);

  // A problem we expected and wrote a safe message for.
  if (error instanceof AppError) {
    return sendError(res, error.status, error.code, error.message, error.fieldErrors);
  }

  // Problems raised by express.json() before our routes run.
  const bodyParserType =
    typeof error === 'object' && error !== null && 'type' in error
      ? String((error as { type: unknown }).type)
      : '';
  if (bodyParserType === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'The request body is not valid JSON.');
  }
  if (bodyParserType === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'That request is too large.');
  }

  // A real bug. Log privately with the request ID; never show details to the user.
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
  console.error(`[${requestId}] Unexpected error:`, error);
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'Something went wrong on our side. Please try again.',
  );
};
