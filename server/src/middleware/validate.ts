/**
 * ============================================================
 * FILE: server/src/middleware/validate.ts
 * PURPOSE: Checks incoming data against a Zod schema before any route code runs.
 * USED BY: every route that accepts data.
 * HOW IT WORKS (plain English): 1) runs the schema on the data 2) if it fails, throws a
 *   400 error listing the bad fields 3) if it passes, replaces the raw data with the
 *   CLEANED data (trimmed, extra fields removed), so routes only ever see safe input.
 * RELATED REQUIREMENT: Section 5.1 (validate every input on the server)
 * ============================================================
 */

import { fieldErrorsFromZod } from '@claimtrack/shared';
import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../errors/AppError';

// ------------------------------------------------------------
// SECTION 1: The core check
// ------------------------------------------------------------
/** Takes a schema and any data; returns the cleaned data or throws a 400 AppError. */
export function parseOrThrow<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Please check the highlighted fields.',
      fieldErrorsFromZod(result.error),
    );
  }
  return result.data;
}

// ------------------------------------------------------------
// SECTION 2: Middleware for request bodies
// What it does: validates req.body and swaps in the cleaned version.
// Why: for URL parameters and query strings, call parseOrThrow() inside the route instead.
// ------------------------------------------------------------
/** Takes a schema; returns middleware that validates the JSON body. */
export function validateBody<S extends z.ZodType>(schema: S): RequestHandler {
  return (req, _res, next) => {
    req.body = parseOrThrow(schema, req.body);
    next();
  };
}
