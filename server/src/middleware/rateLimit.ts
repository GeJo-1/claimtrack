/**
 * ============================================================
 * FILE: server/src/middleware/rateLimit.ts
 * PURPOSE: Limits how many requests one computer (IP address) can make in a time window.
 * USED BY: server/src/app.ts.
 * HOW IT WORKS (plain English): 1) each limiter counts requests per IP address 2) when the
 *   limit is passed it answers "429 Too Many Requests" in our standard error format, with a
 *   Retry-After header saying how long to wait 3) login counts only FAILED attempts, so
 *   normal users are never slowed down.
 *   LIMITATION: counts are kept in this server's memory. They reset when the server restarts,
 *   and several servers would each keep their own count. A production setup with more than
 *   one server would keep the counts in a shared store such as Redis or the database.
 *   BEHIND A PROXY: the server must be told to trust it ("trust proxy"), or every visitor
 *   looks like the proxy's IP. That setting belongs in the deployment notes.
 * RELATED REQUIREMENT: Section 5.1 (rate limiting on login and sign-up)
 * ============================================================
 */

import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/AppError';

// ------------------------------------------------------------
// SECTION 1: The limits (change numbers here only)
// ------------------------------------------------------------
export const RATE_LIMITS = {
  /** Everything under /api: generous, only stops runaway scripts. */
  api: { windowMs: 60 * 1000, limit: 300 },
  /** Failed logins per IP. */
  login: { windowMs: 15 * 60 * 1000, limit: 10 },
  /** New accounts per IP. */
  register: { windowMs: 60 * 60 * 1000, limit: 5 },
} as const;

// ------------------------------------------------------------
// SECTION 2: A small factory so every limiter behaves the same way
// ------------------------------------------------------------
/** Takes the window, the limit and a friendly message; returns a ready limiter. */
function makeLimiter(options: {
  windowMs: number;
  limit: number;
  message: string;
  skipSuccessfulRequests?: boolean;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7', // sends RateLimit and Retry-After headers
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    // Pass our own error to the standard error handler so the response has the usual shape.
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', options.message)),
  });
}

// ------------------------------------------------------------
// SECTION 3: The limiters
// ------------------------------------------------------------
export const apiLimiter = makeLimiter({
  ...RATE_LIMITS.api,
  message: 'You are sending requests too quickly. Please slow down and try again shortly.',
});

export const loginLimiter = makeLimiter({
  ...RATE_LIMITS.login,
  skipSuccessfulRequests: true, // only failed attempts count
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});

export const registerLimiter = makeLimiter({
  ...RATE_LIMITS.register,
  message: 'Too many accounts were created from this connection. Please try again later.',
});
