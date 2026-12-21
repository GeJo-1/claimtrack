/**
 * ============================================================
 * FILE: server/src/claims/submitClaim.ts
 * PURPOSE: Turns a finished draft into a real, submitted claim.
 * USED BY: the submit route.
 * HOW IT WORKS (plain English): 1) checks nothing is missing and the incident date is still
 *   acceptable 2) in ONE all-or-nothing transaction: takes the next reference number, flips the
 *   draft to SUBMITTED (only if it is still a draft), writes the timeline entry the customer sees,
 *   a notification, a SIMULATED email, and the audit entry 3) if two people grab the same number
 *   at the same instant, it quietly tries again (up to 3 times).
 * RELATED REQUIREMENT: Section 5.3 (submission, reference numbers); Section 5.4 (audit); Goal 1 (traceability)
 * ============================================================
 */

import {
  checkIncidentDate,
  formatClaimReference,
  missingForSubmission,
  PRIVACY_NOTICE_VERSION,
  type AuthUser,
  type ClaimTypeCode,
  type FieldErrors,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { isUniqueViolation } from '../db/errors';
import { prisma } from '../db/prisma';
import { AppError, conflict } from '../errors/AppError';
import type { OwnClaim } from './ownClaim';

// ------------------------------------------------------------
// SECTION 1: Is the draft ready?
// ------------------------------------------------------------
function checkReady(claim: OwnClaim, typeCode: ClaimTypeCode): void {
  const fieldErrors: FieldErrors = {};

  for (const field of missingForSubmission(typeCode, claim))
    fieldErrors[field] = ['This answer is still missing.'];

  // A draft may have sat for months: check the incident date against today's rules again.
  if (claim.incidentDate) {
    const problem = checkIncidentDate(claim.incidentDate.toISOString().slice(0, 10));
    if (problem) fieldErrors.incidentDate = [problem];
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Please complete your answers before submitting.',
      fieldErrors,
    );
  }
}

// ------------------------------------------------------------
// SECTION 2: Submit
// ------------------------------------------------------------
export type SubmittedClaim = { id: string; reference: string; status: 'SUBMITTED' };

/** Takes the customer, their draft and the request ID; returns the claim's new reference number. */
export async function submitClaim(input: {
  user: AuthUser;
  claim: OwnClaim;
  typeCode: ClaimTypeCode;
  requestId: string;
}): Promise<SubmittedClaim> {
  const { user, claim, typeCode, requestId } = input;

  if (claim.status !== 'DRAFT') throw conflict('This claim has already been submitted.');
  checkReady(claim, typeCode);

  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const now = new Date();

        // 1. The next reference number. The counter row is locked until this transaction ends.
        const counter = await tx.referenceCounter.upsert({
          where: { year: now.getUTCFullYear() },
          update: { lastNumber: { increment: 1 } },
          create: { year: now.getUTCFullYear(), lastNumber: 1 },
        });
        const reference = formatClaimReference(counter.year, counter.lastNumber);

        // 2. Flip the draft to SUBMITTED, but only if it still IS a draft (protects against double submission).
        const moved = await tx.claim.updateMany({
          where: { id: claim.id, status: 'DRAFT' },
          data: {
            reference,
            status: 'SUBMITTED',
            submittedAt: now,
            statusChangedAt: now,
            consentAcceptedAt: now,
            wizardStep: 4,
          },
        });
        if (moved.count === 0) throw conflict('This claim has already been submitted.');

        // 3. What the customer sees: a timeline entry, a notification and a (simulated) email.
        const message = `We have received your claim. Your reference is ${reference}.`;
        await tx.claimEvent.create({
          data: {
            claimId: claim.id,
            type: 'SUBMITTED',
            message,
            visibleToCustomer: true,
            fromStatus: 'DRAFT',
            toStatus: 'SUBMITTED',
            actorId: user.id,
            createdAt: now,
          },
        });
        await tx.notification.create({
          data: {
            userId: user.id,
            claimId: claim.id,
            type: 'STATUS_CHANGED',
            title: 'We received your claim',
            body: message,
          },
        });
        await tx.outboxMessage.create({
          data: {
            channel: 'EMAIL',
            toAddress: user.email,
            subject: 'We received your claim',
            body: `[SIMULATED: this email was not sent] ${message}`,
            userId: user.id,
            claimId: claim.id,
          },
        });

        // 4. The permanent record.
        await writeAudit(tx, {
          action: 'CLAIM_SUBMITTED',
          actor: actorFromUser(user),
          claimId: claim.id,
          claimReference: reference,
          entityType: 'Claim',
          entityId: claim.id,
          before: { status: 'DRAFT' },
          after: { status: 'SUBMITTED' },
          detail: `Privacy notice ${PRIVACY_NOTICE_VERSION} accepted; information declared true (request ${requestId})`,
        });

        return { id: claim.id, reference, status: 'SUBMITTED' as const };
      });
    } catch (error) {
      if (attempt < 3 && isUniqueViolation(error)) continue; // two submissions collided: try again
      throw error;
    }
  }
}
