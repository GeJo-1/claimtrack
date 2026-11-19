/**
 * ============================================================
 * FILE: server/src/routes/auth.ts
 * PURPOSE: The sign-in related web addresses: login, logout, and "who am I".
 * USED BY: server/src/app.ts (mounted at /api/auth).
 * HOW IT WORKS (plain English): 1) POST /login checks the details, sets the session cookie and
 *   returns who you are plus your CSRF token 2) GET /me returns the same for an existing
 *   session (the website calls it on page load) 3) POST /logout ends the session. Logging out
 *   when you are not signed in is harmless, so it always succeeds.
 * RELATED REQUIREMENT: Section 5.1 (authentication); Section 5.4 (audit)
 * ============================================================
 */

import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
  type SessionPayload,
} from '@claimtrack/shared';
import { Router } from 'express';
import { writeAudit } from '../audit/writeAudit';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../auth/sessionCookie';
import { loginUser } from '../auth/login';
import { revokeSessionByToken } from '../auth/sessions';
import { prisma } from '../db/prisma';
import { unauthenticated } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { validateBody } from '../middleware/validate';
import { registerCustomer } from '../auth/register';

export const authRouter = Router();

// ------------------------------------------------------------
// SECTION 1: Sign in
// ------------------------------------------------------------
authRouter.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as LoginInput; // already checked and cleaned by validateBody
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';

    const result = await loginUser(input, { requestId, previousToken: readSessionCookie(req) });

    setSessionCookie(res, result.token, result.expiresAt);
    const body: SessionPayload = { user: result.user, csrfToken: result.csrfToken };
    res.json(body);
  }),
);

// ------------------------------------------------------------
// SECTION 1b: Register (customers only)
// ------------------------------------------------------------
authRouter.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as RegisterInput; // already checked and cleaned by validateBody
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';

    const result = await registerCustomer(input, {
      requestId,
      previousToken: readSessionCookie(req),
    });

    setSessionCookie(res, result.token, result.expiresAt);
    const body: SessionPayload = { user: result.user, csrfToken: result.csrfToken };
    res.status(201).json(body);
  }),
);

// ------------------------------------------------------------
// SECTION 2: Who am I?
// ------------------------------------------------------------
authRouter.get('/me', (req, res) => {
  if (!req.auth) throw unauthenticated();
  const body: SessionPayload = { user: req.auth.user, csrfToken: req.auth.csrfToken };
  res.json(body);
});

// ------------------------------------------------------------
// SECTION 3: Sign out
// ------------------------------------------------------------
authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = readSessionCookie(req);
    const me = req.auth?.user;

    if (token && me) {
      await prisma.$transaction(async (tx) => {
        await revokeSessionByToken(tx, token);
        await writeAudit(tx, {
          action: 'LOGOUT',
          actor: { id: me.id, role: me.role, label: `${me.firstName} ${me.lastName}` },
          entityType: 'User',
          entityId: me.id,
        });
      });
    }

    clearSessionCookie(res);
    res.status(204).end();
  }),
);
