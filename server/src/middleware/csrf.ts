/**
 * ============================================================
 * FILE: server/src/middleware/csrf.ts
 * PURPOSE: Blocks forged requests that try to ride on a logged-in user's cookie.
 * USED BY: server/src/app.ts (runs after loadSession, before the routes).
 * HOW IT WORKS (plain English): 1) reading data (GET) is always allowed 2) for anything that
 *   changes data, if the browser says which website sent it, it must be OUR website
 *   3) if the person is logged in, the request must also carry the secret token that
 *   belongs to their session. A forged page can do neither.
 * RELATED REQUIREMENT: Section 5.1 (CSRF protection)
 * ============================================================
 */

import { timingSafeEqual } from 'node:crypto';
import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

// ------------------------------------------------------------
// SECTION 1: Helpers
// ------------------------------------------------------------
/** Methods that only READ data. They are never checked (and must never change anything). */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Compares two secrets without revealing, through timing, how many characters matched. */
function sameToken(sent: string, expected: string): boolean {
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ------------------------------------------------------------
// SECTION 2: The middleware
// ------------------------------------------------------------
/** Middleware: rejects unsafe requests that fail the Origin check or the token check. */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  // Layer 2: if the browser names the website that sent this, it must be ours.
  // (Tools like curl send no Origin, so they are judged by the token below.)
  const origin = req.get('Origin');
  if (origin !== undefined && origin !== env.CLIENT_ORIGIN) {
    return next(
      new AppError(
        403,
        'CSRF_FAILED',
        'This request came from an unexpected website, so it was blocked.',
      ),
    );
  }

  // Layer 3: a logged-in request must carry the secret token of its own session.
  if (req.auth) {
    const sent = req.get(CSRF_HEADER_NAME);
    if (!sent || !sameToken(sent, req.auth.csrfToken)) {
      return next(
        new AppError(
          403,
          'CSRF_FAILED',
          'We could not verify this action. Please refresh the page and try again.',
        ),
      );
    }
  }

  next();
};
