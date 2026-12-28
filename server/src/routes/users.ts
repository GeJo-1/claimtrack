/**
 * ============================================================
 * FILE: server/src/routes/users.ts
 * PURPOSE: The administrator's user-management addresses: list accounts, create a staff account, change a
 *   role, deactivate, reactivate, and reset a password.
 * USED BY: server/src/app.ts (mounted at /api/users).
 * HOW IT WORKS (plain English): 1) EVERY route needs the "user:manage" permission, which only
 *   administrators have, so everyone else gets a refusal that is written to the audit log
 *   2) the routes only check the request and hand it to server/src/users/adminUsers.ts, which holds the rules
 *   and writes the audit entries 3) creating an account and resetting a password reply with the one-time
 *   password, which is never stored or logged in readable form; the reply is never cached (see app.ts)
 *   4) there is deliberately no route to delete an account: accounts are deactivated, so the history that
 *   points to them stays complete.
 * RELATED REQUIREMENT: Section 5.2 (user management, role checks on every route); Section 5.4 (audit)
 * ============================================================
 */

import {
  changeRoleSchema,
  createUserSchema,
  userIdParamsSchema,
  type ChangeRoleInput,
  type CreateUserInput,
} from '@claimtrack/shared';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';
import {
  changeRole,
  createStaffAccount,
  deactivateAccount,
  listUsers,
  reactivateAccount,
  resetPassword,
} from '../users/adminUsers';

export const usersRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

// ------------------------------------------------------------
// SECTION 1: The list
// ------------------------------------------------------------
usersRouter.get(
  '/',
  requirePermission('user:manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listUsers());
  }),
);

// ------------------------------------------------------------
// SECTION 2: Create a staff account
// ------------------------------------------------------------
usersRouter.post(
  '/',
  requirePermission('user:manage'),
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const input = req.body as CreateUserInput;
    res.status(201).json(await createStaffAccount(admin, input, requestIdOf(res.locals)));
  }),
);

// ------------------------------------------------------------
// SECTION 3: Change a role
// ------------------------------------------------------------
usersRouter.put(
  '/:id/role',
  requirePermission('user:manage'),
  validateBody(changeRoleSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(userIdParamsSchema, req.params);
    const { role } = req.body as ChangeRoleInput;
    res.json({ user: await changeRole(admin, id, role, requestIdOf(res.locals)) });
  }),
);

// ------------------------------------------------------------
// SECTION 4: Deactivate and reactivate
// ------------------------------------------------------------
usersRouter.post(
  '/:id/deactivate',
  requirePermission('user:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(userIdParamsSchema, req.params);
    res.json({ user: await deactivateAccount(admin, id, requestIdOf(res.locals)) });
  }),
);

usersRouter.post(
  '/:id/reactivate',
  requirePermission('user:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(userIdParamsSchema, req.params);
    res.json({ user: await reactivateAccount(admin, id, requestIdOf(res.locals)) });
  }),
);

// ------------------------------------------------------------
// SECTION 5: Reset a password
// ------------------------------------------------------------
usersRouter.post(
  '/:id/reset-password',
  requirePermission('user:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(userIdParamsSchema, req.params);
    res.json(await resetPassword(admin, id, requestIdOf(res.locals)));
  }),
);
