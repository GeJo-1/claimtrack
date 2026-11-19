/**
 * ============================================================
 * FILE: server/src/security/sessionToken.ts
 * PURPOSE: Creates session tickets and turns them into the hash we store.
 * USED BY: server/src/auth/sessions.ts.
 * HOW IT WORKS (plain English): 1) a ticket is 32 random bytes written as text
 *   2) before saving or looking up, we run it through HMAC-SHA256 with our secret,
 *   so the database never holds a usable ticket. Changing SESSION_SECRET therefore
 *   logs everybody out, which is a handy emergency switch.
 * RELATED REQUIREMENT: Section 5.1 (secure session handling)
 * ============================================================
 */

import { createHmac, randomBytes } from 'node:crypto';
import { env } from '../config/env';

// ------------------------------------------------------------
// SECTION 1: Make a ticket
// ------------------------------------------------------------
/** Returns a new random ticket (43 characters, safe to put in a cookie). */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

// ------------------------------------------------------------
// SECTION 3: Hash a ticket
// ------------------------------------------------------------
/** Takes a ticket; returns the hash that is stored in the database. */
export function hashSessionToken(token: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex');
}
