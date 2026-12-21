/**
 * ============================================================
 * FILE: server/src/staff/loadStaffClaim.ts
 * PURPOSE: Loads a submitted claim for a staff member, or refuses.
 * USED BY: the staff routes that change a claim (take, assign) and later staff actions.
 * HOW IT WORKS (plain English): 1) looks for a claim with this id that is NOT a draft
 *   2) if there is none it answers "not found"; if the claim exists but is an unfinished draft
 *   it also writes a PERMISSION_DENIED audit entry (staff must never reach drafts)
 *   3) returns just enough to make a change safely: status, reference, the customer and who handles it now.
 * RELATED REQUIREMENT: Section 5.2 (staff see submitted claims only); Section 5.4 (audit of denied access)
 * ============================================================
 */

import type { Request, Response } from 'express';
import { claimScope } from '../auth/claimAccess';
import { prisma } from '../db/prisma';
import { notFound } from '../errors/AppError';
import { auditPermissionDenied, requireUser } from '../middleware/authorize';

// ------------------------------------------------------------
// SECTION 1: Load
// ------------------------------------------------------------
/** Takes the request and a claim id; returns the signed-in staff member and the claim's basics. */
export async function loadStaffClaim(req: Request, res: Response, id: string) {
  const user = requireUser(req);

  const claim = await prisma.claim.findFirst({
    where: { id, ...claimScope({ kind: 'staff' }) },
    select: {
      id: true,
      status: true,
      reference: true,
      customerId: true,
      assignedOfficerId: true,
      assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  if (!claim) {
    const exists = await prisma.claim.findUnique({ where: { id }, select: { id: true } });
    if (exists)
      await auditPermissionDenied(user, res, 'Tried to open an unfinished draft claim', id);
    throw notFound('We could not find that claim.');
  }

  return { user, claim };
}

/** The basics of a claim a staff member is about to change. */
export type StaffClaim = Awaited<ReturnType<typeof loadStaffClaim>>['claim'];
