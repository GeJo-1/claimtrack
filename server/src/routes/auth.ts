/**
 * ============================================================
 * FILE: server/src/routes/auth.ts
 * PURPOSE: The sign-in related web addresses: login, logout, "who am I", and the person's own profile.
 * USED BY: server/src/app.ts (mounted at /api/auth).
 * HOW IT WORKS (plain English): 1) POST /login checks the details, sets the session cookie and
 *   returns who you are plus your CSRF token 2) GET /me returns the same for an existing
 *   session (the website calls it on page load) 3) POST /logout ends the session. Logging out
 *   when you are not signed in is harmless, so it always succeeds 4) GET and PUT /profile read and change
 *   the signed-in person's OWN name and phone, and POST /password changes their password. These three
 *   refuse anyone who is not signed in BEFORE looking at the data, and they only ever touch the caller's
 *   own account (the id comes from the session, never from the request).
 * RELATED REQUIREMENT: Section 5.1 (authentication); Section 5.4 (audit)
 * ============================================================
 */

import {
  changePasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  type ChangePasswordInput,
  type LoginInput,
  type ProfileInput,
  type RegisterInput,
  type SessionPayload,
} from '@claimtrack/shared';
import { Router, type RequestHandler } from 'express';
import { writeAudit } from '../audit/writeAudit';
import { changePassword, loadProfile, updateProfile } from '../auth/account';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../auth/sessionCookie';
import { loginUser } from '../auth/login';
import { revokeSessionByToken } from '../auth/sessions';
import { prisma } from '../db/prisma';
import { unauthenticated } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { requireUser } from '../middleware/authorize';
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

// ------------------------------------------------------------
// SECTION 4: My profile (name and phone) and my password
// What it does: lets a signed-in person read and correct their own details and change their password.
// Why: "mustBeSignedIn" runs first, so a signed-out caller gets 401 whatever they send (not a 400 about
//      the body). The email and the role cannot be changed here: the schemas do not contain them.
// ------------------------------------------------------------
const mustBeSignedIn: RequestHandler = (req, _res, next) => {
  requireUser(req);
  next();
};

const requestIdOf = (res: { locals: Record<string, unknown> }): string =>
  typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';

authRouter.get(
  '/profile',
  mustBeSignedIn,
  asyncHandler(async (req, res) => {
    res.json(await loadProfile(requireUser(req).id));
  }),
);

authRouter.put(
  '/profile',
  mustBeSignedIn,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const user = await updateProfile(requireUser(req), req.body as ProfileInput, requestIdOf(res));
    res.json({ user });
  }),
);

authRouter.post(
  '/password',
  mustBeSignedIn,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    if (!req.auth) throw unauthenticated();
    await changePassword(
      user,
      req.auth.sessionId,
      req.body as ChangePasswordInput,
      requestIdOf(res),
    );
    res.status(204).end();
  }),
);
