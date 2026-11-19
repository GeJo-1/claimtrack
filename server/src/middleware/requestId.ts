/**
 * ============================================================
 * FILE: server/src/middleware/requestId.ts
 * PURPOSE: Gives every request a unique ID and sends it back in the X-Request-Id header.
 * USED BY: server/src/app.ts (runs first).
 * HOW IT WORKS (plain English): 1) makes a random ID 2) stores it where later code can
 *   read it (res.locals.requestId) 3) returns it as a header. We deliberately ignore any
 *   ID the client sends, because a client could send junk to confuse our logs.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 5.4 (audit and logging)
 * ============================================================
 */

import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

/** Middleware: attaches a fresh request ID. */
export const requestId: RequestHandler = (_req, res, next) => {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
};
