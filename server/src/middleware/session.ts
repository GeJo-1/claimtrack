/**
 * ============================================================
 * FILE: server/src/middleware/session.ts
 * PURPOSE: On every request, works out who (if anyone) is logged in.
 * USED BY: server/src/app.ts.
 * HOW IT WORKS (plain English): 1) reads the ticket from the cookie 2) if it is valid, sets
 *   req.auth to the user 3) if it is not, clears the cookie. It never blocks a request itself.
 *   Deciding "you must be logged in" or "you must be a supervisor" is the job of the
 *   role middleware (Step 5).
 * RELATED REQUIREMENT: Section 5.1 (sessions); Section 5.2 (role checks come next)
 * ============================================================
 */

import type { RequestHandler } from 'express';
import { clearSessionCookie, SESSION_COOKIE_NAME } from '../auth/sessionCookie';
import { findValidSession } from '../auth/sessions';
import { prisma } from '../db/prisma';
import { asyncHandler } from './asyncHandler';

// A real ticket is 43 characters. Anything much longer is junk, so we don't even look it up.
const MAX_TOKEN_LENGTH = 128;

/** Middleware: fills req.auth when the request carries a valid session cookie. */
export const loadSession: RequestHandler = asyncHandler(async (req, res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];

  if (typeof token === 'string' && token.length > 0 && token.length <= MAX_TOKEN_LENGTH) {
    const auth = await findValidSession(prisma, token);
    if (auth) {
      req.auth = auth;
    } else {
      clearSessionCookie(res); // the ticket is dead, so tell the browser to drop it
    }
  }

  next();
});
