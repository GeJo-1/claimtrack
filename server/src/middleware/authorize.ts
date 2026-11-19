/**
 * ============================================================
 * FILE: server/src/middleware/authorize.ts
 * PURPOSE: The gate in front of protected routes: "you must be signed in AND your role must allow this".
 * USED BY: every protected route (put it on a route like: requirePermission('claim:view:any')).
 * HOW IT WORKS (plain English): 1) no session: 401 "please sign in" 2) a session whose role lacks
 *   the permission: 403 "not allowed", and an audit entry PERMISSION_DENIED is written 3) otherwise
 *   the request carries on. Failing to write the audit entry is logged but never turns a refusal
 *   into a success.
 * RELATED REQUIREMENT: Section 5.2 (role checks on EVERY protected route); Section 5.4 (audit)
 * ============================================================
 */

import { can, type AuthUser, type Permission } from '@claimtrack/shared';
import type { Request, RequestHandler, Response } from 'express';
import { writeAudit } from '../audit/writeAudit';
import { prisma } from '../db/prisma';
import { forbidden, unauthenticated } from '../errors/AppError';
import { asyncHandler } from './asyncHandler';

// ------------------------------------------------------------
// SECTION 1: Who is asking?
// ------------------------------------------------------------
/** Returns the signed-in user, or throws a 401 if nobody is signed in. */
export function requireUser(req: Request): AuthUser {
  if (!req.auth) throw unauthenticated();
  return req.auth.user;
}

// ------------------------------------------------------------
// SECTION 2: Recording a refusal
// ------------------------------------------------------------
/** Writes a PERMISSION_DENIED audit entry. Never throws. */
export async function auditPermissionDenied(
  user: AuthUser,
  res: Response,
  detail: string,
  claimId?: string,
): Promise<void> {
  const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : 'unknown';
  try {
    await writeAudit(prisma, {
      action: 'PERMISSION_DENIED',
      actor: { id: user.id, role: user.role, label: `${user.firstName} ${user.lastName}` },
      claimId: claimId ?? null,
      entityType: claimId ? 'Claim' : null,
      entityId: claimId ?? null,
      detail: `${detail} (request ${requestId})`.slice(0, 300),
    });
  } catch (error) {
    console.error(`[${requestId}] Could not write the PERMISSION_DENIED audit entry:`, error);
  }
}

// ------------------------------------------------------------
// SECTION 3: The gate
// ------------------------------------------------------------
/** Takes one or more permissions; lets the request through if the user's role has ANY of them. */
export function requirePermission(...allowed: Permission[]): RequestHandler {
  return asyncHandler(async (req, res, next) => {
    const user = requireUser(req);
    if (allowed.some((permission) => can(user.role, permission))) return next();

    await auditPermissionDenied(
      user,
      res,
      `Needs ${allowed.join(' or ')}: ${req.method} ${req.baseUrl}${req.path}`,
    );
    throw forbidden();
  });
}
