/**
 * ============================================================
 * FILE: server/src/middleware/asyncHandler.ts
 * PURPOSE: Makes sure an error inside an async route reaches the error handler.
 * USED BY: every route that uses "await".
 * HOW IT WORKS (plain English): wraps the route; if it fails, the failure is passed on
 *   with next(error) instead of being lost, which would leave the browser waiting forever.
 * RELATED REQUIREMENT: Section 5.1 (secure error handling)
 * ============================================================
 */

import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Takes an async route function; returns a safe version of it. */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}
