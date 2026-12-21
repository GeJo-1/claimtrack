/**
 * ============================================================
 * FILE: server/src/routes/customerClaims.ts
 * PURPOSE: What a customer does with their own claim: start it, fill in the wizard, submit it,
 *   delete an unfinished one, and answer an officer's request for more information.
 * USED BY: server/src/app.ts (mounted at /api/claims, next to the read-only routes).
 * HOW IT WORKS (plain English): 1) the permission gate checks the ROLE 2) the claim is loaded only
 *   if it belongs to the signed-in customer 3) answers are validated by the shared wizard rules
 *   4) a step can only be saved while the claim is still a draft, and the draft is updated only
 *   if it is STILL a draft at that instant (so a double click cannot cause harm) 5) a reply to a
 *   request for information is accepted only while that request is open, and moves the claim
 *   back to review (see claims/respondToInformationRequest.ts).
 * RELATED REQUIREMENT: Section 5.3 (claim submission wizard); Section 5.2 (ownership)
 * ============================================================
 */

import {
  claimIdParamsSchema,
  detailsStepSchemaFor,
  incidentStepSchema,
  infoRequestParamsSchema,
  respondToInformationRequestSchema,
  startClaimSchema,
  submitClaimSchema,
  type StartClaimInput,
} from '@claimtrack/shared';
import { Router } from 'express';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { assertDraft, loadOwnClaim } from '../claims/ownClaim';
import { respondToInformationRequest } from '../claims/respondToInformationRequest';
import { submitClaim } from '../claims/submitClaim';
import { prisma } from '../db/prisma';
import { conflict, notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';
import { MAX_OPEN_DRAFTS } from '@claimtrack/shared';
import { deleteDraft } from '../claims/deleteDraft';

export const customerClaimsRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

// ------------------------------------------------------------
// SECTION 1: Step 1, start a draft
// ------------------------------------------------------------
customerClaimsRouter.post(
  '/',
  requirePermission('claim:create'),
  validateBody(startClaimSchema),
  asyncHandler(async (req, res) => {
    const { claimType: code } = req.body as StartClaimInput;
    const user = requireUser(req);
    const openDrafts = await prisma.claim.count({
      where: { customerId: user.id, status: 'DRAFT' },
    });
    if (openDrafts >= MAX_OPEN_DRAFTS) {
      throw conflict(
        `You already have ${MAX_OPEN_DRAFTS} unfinished claims. Please finish or delete one before starting another.`,
      );
    }

    const type = await prisma.claimType.findFirst({
      where: { code, isActive: true },
      select: { id: true, code: true, name: true },
    });
    if (!type) throw notFound('That type of claim is not available.');

    const claim = await prisma.$transaction(async (tx) => {
      const created = await tx.claim.create({
        data: { customerId: user.id, claimTypeId: type.id },
        select: { id: true, status: true, wizardStep: true },
      });
      await tx.claimEvent.create({
        data: {
          claimId: created.id,
          type: 'CREATED',
          message: 'You started a new claim.',
          visibleToCustomer: true,
          actorId: user.id,
        },
      });
      await writeAudit(tx, {
        action: 'CLAIM_CREATED',
        actor: actorFromUser(user),
        claimId: created.id,
        entityType: 'Claim',
        entityId: created.id,
        detail: `Draft claim started: ${type.name} (request ${requestIdOf(res.locals)})`,
      });
      return created;
    });

    res.status(201).json({ claim: { ...claim, claimType: { code: type.code, name: type.name } } });
  }),
);

// ------------------------------------------------------------
// SECTION 2: Step 2, when and where
// ------------------------------------------------------------
customerClaimsRouter.put(
  '/:id/incident',
  requirePermission('claim:edit:own-draft'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { claim } = await loadOwnClaim(req, res, id);
    assertDraft(claim.status);

    const input = parseOrThrow(incidentStepSchema, req.body);
    const wizardStep = Math.max(claim.wizardStep, 2);

    const saved = await prisma.claim.updateMany({
      where: { id, status: 'DRAFT' },
      data: {
        policyNumber: input.policyNumber,
        incidentDate: new Date(`${input.incidentDate}T00:00:00.000Z`),
        incidentLocation: input.incidentLocation,
        wizardStep,
      },
    });
    if (saved.count === 0)
      throw conflict('This claim has already been submitted and can no longer be edited.');

    res.json({ claim: { id, wizardStep } });
  }),
);

// ------------------------------------------------------------
// SECTION 3: Step 3, what happened
// ------------------------------------------------------------
customerClaimsRouter.put(
  '/:id/details',
  requirePermission('claim:edit:own-draft'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { claim, typeCode } = await loadOwnClaim(req, res, id);
    assertDraft(claim.status);
    if (claim.wizardStep < 2) throw conflict('Please complete "When and where" before this step.');

    const input = parseOrThrow(detailsStepSchemaFor(typeCode), req.body); // the vehicle rule depends on the type
    const wizardStep = Math.max(claim.wizardStep, 3);

    const saved = await prisma.claim.updateMany({
      where: { id, status: 'DRAFT' },
      data: {
        incidentDescription: input.incidentDescription,
        estimatedLossGhs: input.estimatedLossGhs,
        vehicleRegistration: input.vehicleRegistration,
        wizardStep,
      },
    });
    if (saved.count === 0)
      throw conflict('This claim has already been submitted and can no longer be edited.');

    res.json({ claim: { id, wizardStep } });
  }),
);

// ------------------------------------------------------------
// SECTION 4: Step 4, submit
// ------------------------------------------------------------
customerClaimsRouter.post(
  '/:id/submit',
  requirePermission('claim:edit:own-draft'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    parseOrThrow(submitClaimSchema, req.body); // both tick-boxes must be ticked
    const { user, claim, typeCode } = await loadOwnClaim(req, res, id);

    const submitted = await submitClaim({
      user,
      claim,
      typeCode,
      requestId: requestIdOf(res.locals),
    });
    res.json({ claim: submitted });
  }),
);

// ------------------------------------------------------------
// SECTION 5: Delete an unfinished claim
// ------------------------------------------------------------
customerClaimsRouter.delete(
  '/:id',
  requirePermission('claim:edit:own-draft'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { user, claim } = await loadOwnClaim(req, res, id);
    if (claim.status !== 'DRAFT') throw conflict('Only unfinished claims can be deleted.');

    await deleteDraft({ user, claim, requestId: requestIdOf(res.locals) });
    res.status(204).end();
  }),
);

// ------------------------------------------------------------
// SECTION 6: Answer a request for information
// What it does: the customer's reply to "please send us more". The claim must be theirs, the
//   request must belong to that claim and still be open. Files for the reply are uploaded
//   BEFORE this call (see routes/documents.ts), each linked to the request.
// ------------------------------------------------------------
customerClaimsRouter.post(
  '/:id/information-requests/:informationRequestId/respond',
  requirePermission('info:respond'),
  asyncHandler(async (req, res) => {
    const { id, informationRequestId } = parseOrThrow(infoRequestParamsSchema, req.params);
    const { response } = parseOrThrow(respondToInformationRequestSchema, req.body);
    const { user, claim } = await loadOwnClaim(req, res, id);

    const result = await respondToInformationRequest({
      user,
      claim,
      informationRequestId,
      response,
      requestId: requestIdOf(res.locals),
    });
    res.json({ claim: result });
  }),
);
