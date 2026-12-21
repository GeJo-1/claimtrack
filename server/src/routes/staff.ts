/**
 * ============================================================
 * FILE: server/src/routes/staff.ts
 * PURPOSE: What claims officers and supervisors need to find and pick up work: the work queue,
 *   one claim's full workspace data, the list of officers, and taking or assigning a claim.
 * USED BY: server/src/app.ts (mounted at /api/staff).
 * HOW IT WORKS (plain English): 1) every route checks the ROLE first (customers and the
 *   administrator are refused and the refusal is audited) 2) the queue is filtered, sorted and
 *   paged by the DATABASE, so it stays fast with thousands of claims 3) the workspace route
 *   gathers everything about one claim in one go: details, customer, files, a checklist with a
 *   completeness score, the full history, requests for information, internal notes, decisions
 *   and (for those allowed to read the audit log) the latest audit entries 4) "take" lets an
 *   officer claim an unassigned claim; "assign" lets a supervisor hand a claim to anyone suitable
 *   5) unfinished drafts never appear anywhere in this file.
 * RELATED REQUIREMENT: Section 5.3 (staff queue and claim workspace); Section 5.2 (permissions)
 * ============================================================
 */

import {
  assignClaimSchema,
  can,
  claimIdParamsSchema,
  OPEN_STATUSES,
  staffQueueQuerySchema,
  type AssignClaimInput,
} from '@claimtrack/shared';
import { Router } from 'express';
import { claimScope } from '../auth/claimAccess';
import { prisma } from '../db/prisma';
import { notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { auditPermissionDenied, requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';
import { assignClaimToOfficer, takeClaim } from '../staff/assignClaim';
import { buildChecklist } from '../staff/checklist';
import { loadStaffClaim } from '../staff/loadStaffClaim';
import { buildQueueOrderBy, buildQueueWhere } from '../staff/queueQuery';

export const staffRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

const STAFF_SCOPE = claimScope({ kind: 'staff' });
const OPEN = [...OPEN_STATUSES];

// ------------------------------------------------------------
// SECTION 1: The work queue
// What it does: one page of claims that match the filters, plus counts for the screen's tabs.
// Why: the counts ignore the filters (except the signed-in person), so tabs show stable numbers.
// ------------------------------------------------------------
const QUEUE_SELECT = {
  id: true,
  reference: true,
  status: true,
  priority: true,
  submittedAt: true,
  statusChangedAt: true,
  estimatedLossGhs: true,
  claimType: { select: { code: true, name: true, icon: true } },
  customer: { select: { firstName: true, lastName: true } },
  assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
} as const;

staffRouter.get(
  '/claims',
  requirePermission('claim:view:any'),
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const query = parseOrThrow(staffQueueQuerySchema, req.query);
    const where = buildQueueWhere(query, user.id);

    const [claims, total, everything, unassigned, mine, byStatusRows] = await Promise.all([
      prisma.claim.findMany({
        where,
        select: QUEUE_SELECT,
        orderBy: buildQueueOrderBy(query.sort, query.order),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.claim.count({ where }),
      prisma.claim.count({ where: STAFF_SCOPE }),
      prisma.claim.count({
        where: { ...STAFF_SCOPE, assignedOfficerId: null, status: { in: OPEN } },
      }),
      prisma.claim.count({
        where: { ...STAFF_SCOPE, assignedOfficerId: user.id, status: { in: OPEN } },
      }),
      prisma.claim.groupBy({ by: ['status'], where: STAFF_SCOPE, _count: { _all: true } }),
    ]);

    const byStatus: Record<string, number> = {};
    for (const row of byStatusRows) byStatus[row.status] = row._count._all;

    res.json({
      claims,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totals: { all: everything, unassigned, mine, byStatus },
    });
  }),
);

// ------------------------------------------------------------
// SECTION 2: Officers (for the assignment choices)
// ------------------------------------------------------------
staffRouter.get(
  '/officers',
  requirePermission('claim:view:any'),
  asyncHandler(async (_req, res) => {
    const [people, loads] = await Promise.all([
      prisma.user.findMany({
        where: { status: 'ACTIVE', role: { in: ['CLAIMS_OFFICER', 'SUPERVISOR'] } },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        select: { id: true, firstName: true, lastName: true, role: true },
      }),
      prisma.claim.groupBy({
        by: ['assignedOfficerId'],
        where: { ...STAFF_SCOPE, status: { in: OPEN }, assignedOfficerId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const openByOfficer = new Map<string, number>();
    for (const row of loads) {
      if (row.assignedOfficerId) openByOfficer.set(row.assignedOfficerId, row._count._all);
    }

    res.json({
      officers: people.map((person) => ({
        ...person,
        openClaims: openByOfficer.get(person.id) ?? 0,
      })),
    });
  }),
);

// ------------------------------------------------------------
// SECTION 3: One claim's workspace data
// ------------------------------------------------------------
const WORKSPACE_SELECT = {
  id: true,
  reference: true,
  status: true,
  priority: true,
  policyNumber: true,
  incidentDate: true,
  incidentLocation: true,
  incidentDescription: true,
  vehicleRegistration: true,
  estimatedLossGhs: true,
  createdAt: true,
  submittedAt: true,
  statusChangedAt: true,
  liabilityAdmittedAt: true,
  dischargeVoucherSignedAt: true,
  settlementRecordedAt: true,
  closedAt: true,
  claimType: {
    select: {
      code: true,
      name: true,
      icon: true,
      requiredDocuments: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, description: true, isRequired: true },
      },
    },
  },
  customer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
  assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
  documents: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
      requiredDocumentId: true,
      informationRequestId: true,
      uploadedBy: { select: { firstName: true, lastName: true, role: true } },
    },
  },
  events: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      type: true,
      message: true,
      visibleToCustomer: true,
      fromStatus: true,
      toStatus: true,
      createdAt: true,
      actor: { select: { firstName: true, lastName: true, role: true } },
    },
  },
  informationRequests: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      message: true,
      requestedItems: true,
      replyByDate: true,
      status: true,
      response: true,
      respondedAt: true,
      createdAt: true,
      requestedBy: { select: { firstName: true, lastName: true } },
    },
  },
  internalNotes: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      body: true,
      createdAt: true,
      author: { select: { id: true, firstName: true, lastName: true } },
    },
  },
  decisions: {
    orderBy: { recommendedAt: 'desc' },
    select: {
      id: true,
      recommendation: true,
      recommendationReason: true,
      recommendedAt: true,
      recommendedBy: { select: { firstName: true, lastName: true } },
      resolution: true,
      resolutionReason: true,
      customerFacingReason: true,
      resolvedAt: true,
      resolvedBy: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

/** How many audit entries the workspace shows (newest first). */
const WORKSPACE_AUDIT_LIMIT = 50;

staffRouter.get(
  '/claims/:id',
  requirePermission('claim:view:any'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const user = requireUser(req);

    const found = await prisma.claim.findFirst({
      where: { id, ...STAFF_SCOPE },
      select: WORKSPACE_SELECT,
    });

    if (!found) {
      const exists = await prisma.claim.findUnique({ where: { id }, select: { id: true } });
      if (exists)
        await auditPermissionDenied(user, res, 'Tried to open an unfinished draft claim', id);
      throw notFound('We could not find that claim.');
    }

    // The checklist is built here, so the screen only has to draw it.
    const { claimType, ...claim } = found;
    const { requiredDocuments, ...type } = claimType;
    const checklist = buildChecklist(requiredDocuments, found.documents);

    // The audit log is for supervisors and administrators (the permission matrix); officers
    // still see the claim's own history above.
    const canViewAudit = can(user.role, 'audit:view');
    const auditHistory = canViewAudit
      ? await prisma.auditLog.findMany({
          where: { claimId: id },
          orderBy: { id: 'desc' },
          take: WORKSPACE_AUDIT_LIMIT,
          select: {
            id: true,
            createdAt: true,
            action: true,
            actorLabel: true,
            actorRole: true,
            detail: true,
            beforeValue: true,
            afterValue: true,
          },
        })
      : [];

    res.json({ claim: { ...claim, claimType: type, checklist, canViewAudit, auditHistory } });
  }),
);

// ------------------------------------------------------------
// SECTION 4: An officer takes a claim
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/take',
  requirePermission('claim:take'),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { user, claim } = await loadStaffClaim(req, res, id);
    const result = await takeClaim({ user, claim, requestId: requestIdOf(res.locals) });
    res.json({ claim: result });
  }),
);

// ------------------------------------------------------------
// SECTION 5: A supervisor assigns a claim
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/assign',
  requirePermission('claim:assign'),
  validateBody(assignClaimSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { officerId } = req.body as AssignClaimInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    const result = await assignClaimToOfficer({
      user,
      claim,
      officerId,
      requestId: requestIdOf(res.locals),
    });
    res.json({ claim: result });
  }),
);
