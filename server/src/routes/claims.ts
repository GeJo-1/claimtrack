/**
 * ============================================================
 * FILE: server/src/routes/claims.ts
 * PURPOSE: Reading claims: the list and a single claim, with permission and ownership checks.
 * USED BY: server/src/app.ts (mounted at /api/claims).
 * HOW IT WORKS (plain English): 1) the permission gate decides if your ROLE may use claims at all
 *   2) the ownership filter decides which claims you may see 3) a claim you may not see answers
 *   "not found" (it does not even confirm the claim exists) and the attempt is audited
 *   4) customers receive fewer fields than staff, only the timeline events meant for them, and
 *   the request for information they still have to answer (never who asked).
 *   More claim routes (create, update, status changes) arrive in later steps.
 * RELATED REQUIREMENT: Section 5.2 (permissions, ownership); Section 5.4 (audit of denied access)
 * ============================================================
 */

import { claimIdParamsSchema } from '@claimtrack/shared';
import { Router } from 'express';
import { claimScope, claimViewerFor } from '../auth/claimAccess';
import { prisma } from '../db/prisma';
import { forbidden, notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { auditPermissionDenied, requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow } from '../middleware/validate';

export const claimsRouter = Router();

// ------------------------------------------------------------
// SECTION 1: Which fields each kind of viewer receives
// Why: the safest way to keep internal data from a customer is never to select it.
// ------------------------------------------------------------
const CUSTOMER_LIST_SELECT = {
  id: true,
  reference: true,
  status: true,
  claimTypeId: true,
  incidentDate: true,
  wizardStep: true,
  createdAt: true,
  submittedAt: true,
  statusChangedAt: true,
  claimType: { select: { code: true, name: true, icon: true } },
} as const;

const STAFF_LIST_SELECT = {
  ...CUSTOMER_LIST_SELECT,
  priority: true,
  customerId: true,
  assignedOfficerId: true,
} as const;

const CUSTOMER_DETAIL_SELECT = {
  ...CUSTOMER_LIST_SELECT,
  policyNumber: true,
  incidentLocation: true,
  incidentDescription: true,
  vehicleRegistration: true,
  estimatedLossGhs: true,
  claimType: { select: { code: true, name: true, icon: true } },
  // Only the timeline entries written for the customer to read.
  events: {
    where: { visibleToCustomer: true },
    orderBy: { createdAt: 'asc' },
    select: { type: true, message: true, fromStatus: true, toStatus: true, createdAt: true },
  },
  // The request for information still waiting for an answer (at most one is shown). The officer's
  // name is never selected, so it can never be sent.
  informationRequests: {
    where: { status: 'OPEN' },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, message: true, requestedItems: true, replyByDate: true, createdAt: true },
  },
} as const;

const STAFF_DETAIL_SELECT = {
  ...STAFF_LIST_SELECT,
  policyNumber: true,
  incidentLocation: true,
  incidentDescription: true,
  vehicleRegistration: true,
  claimType: { select: { code: true, name: true, icon: true } },
  events: {
    orderBy: { createdAt: 'asc' },
    select: {
      type: true,
      message: true,
      fromStatus: true,
      toStatus: true,
      createdAt: true,
      visibleToCustomer: true,
    },
  },
} as const;

const LIST_LIMIT = 200; // proper filters and paging arrive with the staff workspace

// ------------------------------------------------------------
// SECTION 2: List claims
// ------------------------------------------------------------
claimsRouter.get(
  '/',
  requirePermission('claim:view:own', 'claim:view:any'),
  asyncHandler(async (req, res) => {
    const viewer = claimViewerFor(requireUser(req));
    if (!viewer) throw forbidden();

    const where = claimScope(viewer);
    const orderBy = { statusChangedAt: 'desc' } as const;
    const claims =
      viewer.kind === 'staff'
        ? await prisma.claim.findMany({
            where,
            select: STAFF_LIST_SELECT,
            orderBy,
            take: LIST_LIMIT,
          })
        : await prisma.claim.findMany({
            where,
            select: CUSTOMER_LIST_SELECT,
            orderBy,
            take: LIST_LIMIT,
          });

    res.json({ claims });
  }),
);

// ------------------------------------------------------------
// SECTION 3: One claim
// ------------------------------------------------------------
claimsRouter.get(
  '/:id',
  requirePermission('claim:view:own', 'claim:view:any'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const user = requireUser(req);
    const viewer = claimViewerFor(user);
    if (!viewer) throw forbidden();

    // The ownership rule is part of the query: a claim outside this person's view comes back empty.
    const where = { id, ...claimScope(viewer) };
    const claim =
      viewer.kind === 'staff'
        ? await prisma.claim.findFirst({ where, select: STAFF_DETAIL_SELECT })
        : await prisma.claim.findFirst({ where, select: CUSTOMER_DETAIL_SELECT });

    if (!claim) {
      // If it exists but is not theirs, record the attempt. Either way the answer is the same "not found".
      const exists = await prisma.claim.findUnique({ where: { id }, select: { id: true } });
      if (exists)
        await auditPermissionDenied(
          user,
          res,
          'Tried to open a claim they are not allowed to see',
          id,
        );
      throw notFound('We could not find that claim.');
    }

    res.json({ claim });
  }),
);
