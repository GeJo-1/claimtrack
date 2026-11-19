/**
 * ============================================================
 * FILE: server/src/tests/helpers.ts
 * PURPOSE: Shared helpers for the API tests: the app, the demo users, and a sign-in shortcut.
 * USED BY: every *.test.ts file in this folder.
 * HOW IT WORKS (plain English): 1) builds the app once per test file 2) signIn() logs a demo
 *   user in and returns an "agent" that remembers the session cookie, plus the CSRF token.
 *   The demo password is the synthetic one from the seed, not a real secret.
 * RELATED REQUIREMENT: Section 9 (API tests with Supertest)
 * ============================================================
 */

import request from 'supertest';
import { createApp } from '../app';
import { prisma } from '../db/prisma';

// ------------------------------------------------------------
// SECTION 1: The app and the demo users
// ------------------------------------------------------------
export const app = createApp();
export { prisma };

export const DEMO_PASSWORD = 'ClaimTrack#2026';
export const EMAILS = {
  customer: 'kojo.appiah@claimtrack.demo',
  officer: 'kofi.asante@claimtrack.demo',
  lockTarget: 'yaw.darko@claimtrack.demo', // the account the lockout test locks on purpose
  supervisor: 'kwame.boateng@claimtrack.demo',
  admin: 'efua.owusu@claimtrack.demo',
} as const;

// ------------------------------------------------------------
// SECTION 2: Signing in
// ------------------------------------------------------------
export type Session = { agent: ReturnType<typeof request.agent>; csrfToken: string };

/** Signs a demo user in; returns an agent that carries the session cookie, and the CSRF token. */
export async function signIn(email: string): Promise<Session> {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
  if (response.status !== 200)
    throw new Error(`Could not sign in as ${email} (status ${response.status}).`);
  return { agent, csrfToken: response.body.csrfToken as string };
}

// ------------------------------------------------------------
// SECTION 3: Reading replies
// ------------------------------------------------------------
/** The "Set-Cookie" line for the session, or an empty string. */
export function sessionCookieLine(response: request.Response): string {
  const lines = (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  return lines.find((line) => line.startsWith('ct_session=')) ?? '';
}

/** The error code in a standard error reply (for example "FORBIDDEN"). */
export const errorCode = (body: unknown): string | undefined =>
  (body as { error?: { code?: string } } | null)?.error?.code;

/** The error message in a standard error reply. */
export const errorMessage = (body: unknown): string | undefined =>
  (body as { error?: { message?: string } } | null)?.error?.message;
