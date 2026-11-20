/**
 * ============================================================
 * FILE: server/src/claims/ownClaim.ts
 * PURPOSE: Loads a claim that belongs to the signed-in customer, or refuses.
 * USED BY: the customer claim routes (saving steps, submitting).
 * HOW IT WORKS (plain English): 1) looks for a claim with this id AND this owner 2) if there is
 *   none, answers "not found", and if the claim exists but belongs to someone else it also writes
 *   a PERMISSION_DENIED audit entry 3) returns the saved answers so the caller can check them.
 * RELATED REQUIREMENT: Section 5.2 (ownership checks); Section 5.4 (audit of denied access)
 * ============================================================
 */

import { isClaimTypeCode, type AuthUser, type ClaimTypeCode } from '@claimtrack/shared';
import type { Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { conflict, notFound } from '../errors/AppError';
import { auditPermissionDenied, requireUser } from '../middleware/authorize';

// ------------------------------------------------------------
// SECTION 1: Load the customer's own claim
// ------------------------------------------------------------
/** Takes the request and a claim id; returns the user, the claim's saved answers and its type code. */
export async function loadOwnClaim(req: Request, res: Response, id: string) {
  const user: AuthUser = requireUser(req);

  const claim = await prisma.claim.findFirst({
    where: { id, customerId: user.id }, // the ownership rule is part of the query
    select: {
      id: true,
      status: true,
      reference: true,
      wizardStep: true,
      policyNumber: true,
      incidentDate: true,
      incidentLocation: true,
      incidentDescription: true,
      vehicleRegistration: true,
      estimatedLossGhs: true,
      claimType: { select: { code: true } },
    },
  });

  if (!claim) {
    const exists = await prisma.claim.findUnique({ where: { id }, select: { id: true } });
    if (exists)
      await auditPermissionDenied(user, res, 'Tried to change a claim that is not theirs', id);
    throw notFound('We could not find that claim.');
  }

  const typeCode: ClaimTypeCode | undefined = isClaimTypeCode(claim.claimType.code)
    ? claim.claimType.code
    : undefined;
  if (!typeCode) throw new Error(`Claim ${id} has an unknown claim type code.`);

  return { user, claim, typeCode };
}

/** The saved answers of a customer's own claim. */
export type OwnClaim = Awaited<ReturnType<typeof loadOwnClaim>>['claim'];

// ------------------------------------------------------------
// SECTION 2: Only drafts can be edited
// ------------------------------------------------------------
/** Throws a 409 unless the claim is still a draft. */
export function assertDraft(status: string): void {
  if (status !== 'DRAFT')
    throw conflict('This claim has already been submitted and can no longer be edited.');
}
