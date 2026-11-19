/**
 * ============================================================
 * FILE: server/src/auth/sessionCookie.ts
 * PURPOSE: Sets and clears the login cookie with the right security flags.
 * USED BY: the session middleware now; login and logout in Step 4.
 * HOW IT WORKS (plain English): 1) httpOnly: page scripts cannot read it 2) SameSite=Lax:
 *   other websites cannot send it along with form posts 3) Secure (production only):
 *   only sent over HTTPS 4) in production the name starts with "__Host-", which makes the
 *   browser refuse the cookie unless it is Secure, path "/" and has no Domain.
 * RELATED REQUIREMENT: Section 5.1 (cookie sessions: httpOnly, SameSite, Secure)
 * ============================================================
 */

import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

// ------------------------------------------------------------
// SECTION 1: Name and options
// ------------------------------------------------------------
const isProduction = env.NODE_ENV === 'production';

export const SESSION_COOKIE_NAME = isProduction ? '__Host-ct_session' : 'ct_session';

const baseOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
};

// ------------------------------------------------------------
// SECTION 2: Set and clear
// ------------------------------------------------------------
/** Puts the ticket in the browser's cookie jar until the absolute expiry. */
export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, token, { ...baseOptions, expires: expiresAt });
}

/** Tells the browser to forget the ticket (same options are required to match the original). */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, baseOptions);
}
