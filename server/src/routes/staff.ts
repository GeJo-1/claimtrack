/**
 * ============================================================
 * FILE: server/src/routes/staff.ts
 * PURPOSE: What claims officers and supervisors need to find and pick up work: the work queue,
 *   one claim's full workspace data, the list of officers, taking or assigning a claim, changing its
 *   status, asking the customer for information, and internal notes.
 * USED BY: server/src/app.ts (mounted at /api/staff).
 * HOW IT WORKS (plain English): 1) every route checks the ROLE first (customers and the
 *   administrator are refused and the refusal is audited) 2) the queue is filtered, sorted and
 *   paged by the DATABASE, so it stays fast with thousands of claims 3) the workspace route
 *   gathers everything about one claim in one go: details, customer, files, a checklist with a
 *   completeness score, the full history, requests for information, internal notes, decisions
 *   and (for those allowed to read the audit log) the latest audit entries 4) "take" lets an
 *   officer claim an unassigned claim; "assign" lets a supervisor hand a claim to anyone suitable
 *   5) the officer handling a claim (or a supervisor) can change its status, ask the customer
 *   for more information and add internal notes; every one of those writes an audit entry
 *   6) an officer RECOMMENDS a decision with a reason; only a supervisor can give the final answer
 *   (approve, decline or send back) 7) unfinished drafts never appear anywhere in this file
 *   8) the approvals list (supervisors only) shows every recommendation still waiting for a final answer,
 *   oldest first, so the longest wait is on top 9) staff can open an uploaded file in the browser
 *   (pictures and PDFs only; every opening is audited) 10) "my activity" lists the signed-in person's own
 *   recent actions from the audit log, never anyone else's 11) the management dashboard figures
 *   (supervisors and administrators), all counted from the real claim records 12) the NIC deadline clock
 *   (see server/src/sla) is worked out for queue rows, the claim workspace, the dashboard and the SLA
 *   monitor, so every screen shows the same colour for the same claim.
 * RELATED REQUIREMENT: Section 5.3 (staff queue and claim workspace); Section 5.2 (permissions)
 * ============================================================
 */

import { access } from 'node:fs/promises';
import {
  addNoteSchema,
  assignClaimSchema,
  can,
  CLAIM_STATUS_LABELS,
  changeStatusSchema,
  claimDocumentParamsSchema,
  claimIdParamsSchema,
  OPEN_STATUSES,
  recommendDecisionSchema,
  requestInformationSchema,
  resolveDecisionSchema,
  staffActionsFor,
  staffQueueQuerySchema,
  type AddNoteInput,
  type AssignClaimInput,
  type AuthUser,
  type ChangeStatusInput,
  type RecommendDecisionInput,
  type RequestInformationInput,
  type ResolveDecisionInput,
} from '@claimtrack/shared';
import { Router, type Response } from 'express';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { claimScope } from '../auth/claimAccess';
import { prisma } from '../db/prisma';
import { toCsv } from '../reports/csv';
import { buildDashboard } from '../dashboard/buildDashboard';
import { buildInsights } from '../insights/buildInsights';
import { storedFilePath } from '../documents/storage';
import { AppError, conflict, notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { auditPermissionDenied, requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';
import { addNote } from '../staff/addNote';
import { assignClaimToOfficer, takeClaim } from '../staff/assignClaim';
import { changeStatus } from '../staff/changeStatus';
import { buildChecklist } from '../staff/checklist';
import { loadStaffClaim } from '../staff/loadStaffClaim';
import { buildQueueOrderBy, buildQueueWhere } from '../staff/queueQuery';
import { recommendDecision } from '../staff/recommendDecision';
import { requestInformation } from '../staff/requestInformation';
import { resolveDecision } from '../staff/resolveDecision';
import { loadSlaConfig } from '../sla/loadSlaConfig';
import { computeSla } from '../sla/slaClock';

export const staffRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

/** If the refusal was "you are not the handler" (403), record it as a PERMISSION_DENIED entry. */
async function auditRefusal(
  user: AuthUser,
  res: Response,
  error: unknown,
  claimId: string,
  what: string,
): Promise<void> {
  if (error instanceof AppError && error.status === 403)
    await auditPermissionDenied(user, res, `${what} refused: not the handling officer`, claimId);
}

const DAY_MS = 86_400_000;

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
  // The three key dates feed the NIC deadline clock (they are not sent to the screen as they are).
  liabilityAdmittedAt: true,
  dischargeVoucherSignedAt: true,
  settlementRecordedAt: true,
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

    const [claims, total, everything, unassigned, mine, byStatusRows, sla] = await Promise.all([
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
      loadSlaConfig(),
    ]);

    const byStatus: Record<string, number> = {};
    for (const row of byStatusRows) byStatus[row.status] = row._count._all;

    // How many whole days each claim has waited since it was submitted (the screen only draws it).
    const now = Date.now();
    const rows = claims.map(
      ({ liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt, ...claim }) => ({
        ...claim,
        ageDays: claim.submittedAt
          ? Math.max(Math.floor((now - claim.submittedAt.getTime()) / DAY_MS), 0)
          : null,
        // The NIC deadline clock, or null when no deadline is running for this claim.
        sla: computeSla(
          { liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt },
          new Date(now),
          sla.rules,
          sla.holidays,
        ),
      }),
    );

    res.json({
      claims: rows,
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
// SECTION 2b: Decisions waiting for a supervisor
// What it does: lists recommendations that have no final answer yet, oldest first, with enough
//   facts to choose which to open (the supervisor gives the answer inside the claim workspace).
// Why: only people allowed to give the final answer may see this list ("decision:resolve").
//   The list is capped at 100, and "total" tells the screen if more exist.
// ------------------------------------------------------------
const APPROVALS_LIMIT = 100;

staffRouter.get(
  '/approvals',
  requirePermission('decision:resolve'),
  asyncHandler(async (_req, res) => {
    const where = {
      resolvedAt: null,
      claim: { ...STAFF_SCOPE, status: 'DECISION_PENDING' as const },
    };

    const [pending, total] = await Promise.all([
      prisma.decision.findMany({
        where,
        orderBy: { recommendedAt: 'asc' },
        take: APPROVALS_LIMIT,
        select: {
          id: true,
          recommendation: true,
          recommendationReason: true,
          recommendedAt: true,
          recommendedBy: { select: { firstName: true, lastName: true } },
          claim: {
            select: {
              id: true,
              reference: true,
              priority: true,
              estimatedLossGhs: true,
              claimType: { select: { code: true, name: true, icon: true } },
              customer: { select: { firstName: true, lastName: true } },
              assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
            },
          },
        },
      }),
      prisma.decision.count({ where }),
    ]);

    // How many whole days each recommendation has been waiting (the screen only draws it).
    const now = Date.now();
    const approvals = pending.map((item) => ({
      ...item,
      waitingDays: Math.max(Math.floor((now - item.recommendedAt.getTime()) / DAY_MS), 0),
    }));

    res.json({ approvals, total });
  }),
);

// ------------------------------------------------------------
// SECTION 2c: Opening an uploaded file (the document viewer)
// What it does: sends one file of a claim to the browser so staff can read it on screen.
// Why: 1) the claim is loaded with the staff rule (drafts are refused and audited) and the file
//      must belong to THAT claim 2) only pictures and PDFs are shown inline; anything else is
//      refused here and can still be saved through the normal download route 3) the headers
//      stop the browser from guessing a different type or running anything inside the file
//      4) every opening writes an audit entry (the DOCUMENT_DOWNLOADED action, worded "Viewed").
// ------------------------------------------------------------
const INLINE_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png'];

staffRouter.get(
  '/claims/:id/documents/:documentId/file',
  requirePermission('claim:view:any'),
  asyncHandler(async (req, res, next) => {
    const { id, documentId } = parseOrThrow(claimDocumentParamsSchema, req.params);
    const { user, claim } = await loadStaffClaim(req, res, id);

    // The file must belong to this claim: an id from another claim finds nothing.
    const document = await prisma.claimDocument.findFirst({
      where: { id: documentId, claimId: id },
      select: { id: true, originalName: true, storedName: true, mimeType: true },
    });
    if (!document) throw notFound('We could not find that document.');
    if (!INLINE_TYPES.includes(document.mimeType))
      throw conflict('This file type cannot be shown on screen. Please download it.');

    const filePath = storedFilePath(document.storedName);
    try {
      await access(filePath);
    } catch {
      throw notFound('This document is not available right now.');
    }

    await writeAudit(prisma, {
      action: 'DOCUMENT_DOWNLOADED',
      actor: actorFromUser(user),
      claimId: id,
      ...(claim.reference ? { claimReference: claim.reference } : {}),
      entityType: 'ClaimDocument',
      entityId: document.id,
      detail: `Viewed "${document.originalName}" (request ${requestIdOf(res.locals)})`,
    });

    res.sendFile(
      filePath,
      {
        dotfiles: 'allow',
        headers: {
          'Content-Type': document.mimeType,
          'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        },
      },
      (error) => {
        if (error && !res.headersSent) next(error);
      },
    );
  }),
);

// ------------------------------------------------------------
// SECTION 2d: My activity
// What it does: the signed-in person's own recent actions (what they changed or opened), newest
//   first, plus how many they did in the last 7 days.
// Why: it reads the audit log but ONLY rows made by this person, so nobody sees anyone else's
//   actions here (the full audit log stays with supervisors and administrators). Sign-in and
//   sign-out entries are left out; they are about the session, not about claim work.
// ------------------------------------------------------------
const ACTIVITY_LIMIT = 100;
const SESSION_ACTIONS = ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT'] as const;

staffRouter.get(
  '/activity',
  requirePermission('claim:view:any'),
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const mine = { actorId: user.id, action: { notIn: [...SESSION_ACTIONS] } };
    const weekAgo = new Date(Date.now() - 7 * DAY_MS);

    const [entries, week] = await Promise.all([
      prisma.auditLog.findMany({
        where: mine,
        orderBy: { id: 'desc' },
        take: ACTIVITY_LIMIT,
        select: {
          id: true,
          createdAt: true,
          action: true,
          claimId: true,
          claimReference: true,
          detail: true,
        },
      }),
      prisma.auditLog.groupBy({
        by: ['action'],
        where: { ...mine, createdAt: { gte: weekAgo } },
        _count: { _all: true },
      }),
    ]);

    const lastSevenDays: Record<string, number> = {};
    for (const row of week) lastSevenDays[row.action] = row._count._all;

    res.json({ activity: entries, lastSevenDays });
  }),
);

// ------------------------------------------------------------
// SECTION 2e: The management dashboard
// What it does: every figure on the /manage screen, in one answer.
// Why: only people with the "dashboard:view" permission (supervisors and administrators) may ask.
//   All submitted claims are read in ONE query, so the figures always agree with each other;
//   buildDashboard() does the counting (and is tested on its own).
// ------------------------------------------------------------
staffRouter.get(
  '/dashboard',
  requirePermission('dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [found, staff, sla] = await Promise.all([
      prisma.claim.findMany({
        where: STAFF_SCOPE,
        select: {
          id: true,
          reference: true,
          status: true,
          priority: true,
          submittedAt: true,
          statusChangedAt: true,
          liabilityAdmittedAt: true,
          dischargeVoucherSignedAt: true,
          settlementRecordedAt: true,
          claimType: { select: { code: true, name: true } },
          assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
      prisma.user.findMany({
        where: { role: { in: ['CLAIMS_OFFICER', 'SUPERVISOR'] } },
        select: { id: true, firstName: true, lastName: true, role: true, status: true },
      }),
      loadSlaConfig(),
    ]);

    const now = new Date();
    const rows = found.map(
      ({ liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt, ...claim }) => ({
        ...claim,
        sla: computeSla(
          { liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt },
          now,
          sla.rules,
          sla.holidays,
        ),
      }),
    );

    const people = staff.flatMap((person) =>
      person.role === 'CLAIMS_OFFICER' || person.role === 'SUPERVISOR'
        ? [
            {
              id: person.id,
              firstName: person.firstName,
              lastName: person.lastName,
              role: person.role,
              active: person.status === 'ACTIVE',
            },
          ]
        : [],
    );
    res.json(buildDashboard(rows, people, now));
  }),
);

// ------------------------------------------------------------
// SECTION 2f: The SLA and risk monitor
// What it does: every claim that has a NIC deadline running, nearest deadline first, with the rules
//   that were used so the screen can state them.
// Why: only people with "dashboard:view" may ask. Claims with no running deadline (no liability yet,
//   declined, or already paid) are not listed. Customer names are left out on purpose: this
//   screen is about deadlines, and the administrator may see it.
// ------------------------------------------------------------
staffRouter.get(
  '/sla',
  requirePermission('dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [found, config] = await Promise.all([
      prisma.claim.findMany({
        where: {
          ...STAFF_SCOPE,
          liabilityAdmittedAt: { not: null },
          settlementRecordedAt: null,
        },
        select: {
          id: true,
          reference: true,
          status: true,
          priority: true,
          liabilityAdmittedAt: true,
          dischargeVoucherSignedAt: true,
          settlementRecordedAt: true,
          claimType: { select: { name: true } },
          assignedOfficer: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
      loadSlaConfig(),
    ]);

    const now = new Date();
    const claims = found
      .flatMap(
        ({ liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt, ...claim }) => {
          const sla = computeSla(
            { liabilityAdmittedAt, dischargeVoucherSignedAt, settlementRecordedAt },
            now,
            config.rules,
            config.holidays,
          );
          return sla
            ? [
                {
                  id: claim.id,
                  reference: claim.reference,
                  status: claim.status,
                  priority: claim.priority,
                  typeName: claim.claimType.name,
                  assignedTo: claim.assignedOfficer
                    ? `${claim.assignedOfficer.firstName} ${claim.assignedOfficer.lastName}`
                    : null,
                  sla,
                },
              ]
            : [];
        },
      )
      .sort(
        (a, b) =>
          a.sla.daysLeft - b.sla.daysLeft || (a.reference ?? '').localeCompare(b.reference ?? ''),
      );

    res.json({
      generatedAt: now.toISOString(),
      claims,
      rules: config.rules,
      holidayCount: config.holidays.size,
    });
  }),
);

// ------------------------------------------------------------
// SECTION 2g: Bottlenecks and review flags
// What it does: reads every submitted claim and every recorded status change ONCE, then lets
//   buildInsights() work out how long claims stay in each stage and which claims deserve a second look.
// Why: only people with "dashboard:view" may ask. Customer names and contact details are never sent:
//   a flag points at claim references, and a supervisor opens the claim to see the people involved.
//   Flags change nothing about a claim (no delay, no decision): they only inform a person.
// ------------------------------------------------------------
staffRouter.get(
  '/insights',
  requirePermission('dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [found, changes] = await Promise.all([
      prisma.claim.findMany({
        where: STAFF_SCOPE,
        select: {
          id: true,
          reference: true,
          status: true,
          submittedAt: true,
          statusChangedAt: true,
          incidentDate: true,
          policyNumber: true,
          vehicleRegistration: true,
          estimatedLossGhs: true,
          customerId: true,
          claimType: { select: { code: true, name: true } },
        },
      }),
      prisma.claimEvent.findMany({
        where: { toStatus: { not: null }, claim: STAFF_SCOPE },
        select: { claimId: true, toStatus: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const rows = found.map((claim) => ({
      ...claim,
      estimatedLossGhs:
        claim.estimatedLossGhs === null ? null : Number(claim.estimatedLossGhs.toString()),
    }));
    const events = changes.flatMap((change) =>
      change.toStatus === null
        ? []
        : [{ claimId: change.claimId, toStatus: change.toStatus, createdAt: change.createdAt }],
    );

    res.json(buildInsights(rows, events, new Date()));
  }),
);

// ------------------------------------------------------------
// SECTION 2h: The claims register (CSV)
// What it does: one row per submitted claim, as a file that opens in Excel.
// Why: only people with "dashboard:view" may ask. The file carries what a management report needs
//   (reference, type, status, priority, dates, who holds it, NIC deadline position) and leaves out
//   customer names, contact details, amounts and the description, because the administrator may
//   download it too and administrators do not work on claim contents. Deadline positions are
//   written as words ("Overdue by 2 days"), never as negative numbers.
// ------------------------------------------------------------
const PRIORITY_WORDS = { LOW: 'Low', NORMAL: 'Normal', HIGH: 'High' } as const;
const SLA_WORDS = { GREEN: 'On track', AMBER: 'Getting close', RED: 'Urgent' } as const;

staffRouter.get(
  '/reports/claims.csv',
  requirePermission('dashboard:view'),
  asyncHandler(async (_req, res) => {
    const [found, config] = await Promise.all([
      prisma.claim.findMany({
        where: STAFF_SCOPE,
        orderBy: [{ submittedAt: 'desc' }, { reference: 'asc' }],
        select: {
          reference: true,
          status: true,
          priority: true,
          submittedAt: true,
          liabilityAdmittedAt: true,
          dischargeVoucherSignedAt: true,
          settlementRecordedAt: true,
          claimType: { select: { name: true } },
          assignedOfficer: { select: { firstName: true, lastName: true } },
        },
      }),
      loadSlaConfig(),
    ]);

    const now = new Date();
    const rows = found.map((claim) => {
      const sla = computeSla(
        {
          liabilityAdmittedAt: claim.liabilityAdmittedAt,
          dischargeVoucherSignedAt: claim.dischargeVoucherSignedAt,
          settlementRecordedAt: claim.settlementRecordedAt,
        },
        now,
        config.rules,
        config.holidays,
      );
      const position = !sla
        ? ''
        : sla.level === 'OVERDUE'
          ? `Overdue by ${-sla.daysLeft} ${sla.daysLeft === -1 ? 'day' : 'days'}`
          : sla.daysLeft === 0
            ? 'Due today'
            : `${SLA_WORDS[sla.level]}, ${sla.daysLeft} ${sla.daysLeft === 1 ? 'day' : 'days'} left`;
      return [
        claim.reference ?? '',
        claim.claimType.name,
        CLAIM_STATUS_LABELS[claim.status],
        PRIORITY_WORDS[claim.priority],
        claim.submittedAt ? claim.submittedAt.toISOString().slice(0, 10) : '',
        claim.submittedAt
          ? Math.max(Math.floor((now.getTime() - claim.submittedAt.getTime()) / DAY_MS), 0)
          : '',
        claim.assignedOfficer
          ? `${claim.assignedOfficer.firstName} ${claim.assignedOfficer.lastName}`
          : 'Unassigned',
        sla ? sla.stageLabel : '',
        sla ? sla.dueOn : '',
        position,
      ];
    });

    res
      .status(200)
      .type('text/csv; charset=utf-8')
      .set(
        'Content-Disposition',
        `attachment; filename="claimtrack-claims-${now.toISOString().slice(0, 10)}.csv"`,
      )
      .set('Cache-Control', 'private, no-store')
      .send(
        toCsv(
          [
            'Reference',
            'Claim type',
            'Status',
            'Priority',
            'Submitted',
            'Days since submission',
            'Assigned to',
            'NIC deadline for',
            'NIC due date',
            'NIC deadline position',
          ],
          rows,
        ),
      );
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

    // What this person may do next, so the screen only shows buttons that will work.
    const actions = staffActionsFor({
      role: user.role,
      userId: user.id,
      status: found.status,
      assignedOfficerId: found.assignedOfficer?.id ?? null,
    });

    const config = await loadSlaConfig();
    const sla = computeSla(found, new Date(), config.rules, config.holidays);

    res.json({
      claim: { ...claim, claimType: type, checklist, actions, canViewAudit, auditHistory, sla },
    });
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

// ------------------------------------------------------------
// SECTION 6: Change a claim's status
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/status',
  requirePermission('claim:advance'),
  validateBody(changeStatusSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { toStatus } = req.body as ChangeStatusInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    try {
      const result = await changeStatus({
        user,
        claim,
        toStatus,
        requestId: requestIdOf(res.locals),
      });
      res.json({ claim: result });
    } catch (error) {
      await auditRefusal(user, res, error, id, `Status change to ${toStatus}`);
      throw error;
    }
  }),
);

// ------------------------------------------------------------
// SECTION 7: Ask the customer for more information
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/information-requests',
  requirePermission('info:request'),
  validateBody(requestInformationSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const request = req.body as RequestInformationInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    try {
      const result = await requestInformation({
        user,
        claim,
        request,
        requestId: requestIdOf(res.locals),
      });
      res.status(201).json({ claim: result });
    } catch (error) {
      await auditRefusal(user, res, error, id, 'Request for information');
      throw error;
    }
  }),
);

// ------------------------------------------------------------
// SECTION 8: Add an internal note
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/notes',
  requirePermission('note:add'),
  validateBody(addNoteSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const { body } = req.body as AddNoteInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    const note = await addNote({ user, claim, body, requestId: requestIdOf(res.locals) });
    res.status(201).json({ note });
  }),
);

// ------------------------------------------------------------
// SECTION 9: An officer recommends a decision
// What it does: records "approve" or "decline" with a reason and sends the claim to a supervisor.
// Why: an officer can never finalise a decision alone.
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/decisions',
  requirePermission('decision:recommend'),
  validateBody(recommendDecisionSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const recommendation = req.body as RecommendDecisionInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    try {
      const result = await recommendDecision({
        user,
        claim,
        recommendation,
        requestId: requestIdOf(res.locals),
      });
      res.status(201).json({ claim: result });
    } catch (error) {
      await auditRefusal(user, res, error, id, 'Recommendation');
      throw error;
    }
  }),
);

// ------------------------------------------------------------
// SECTION 10: A supervisor gives the final answer
// What it does: approves, declines or sends the claim back, with a reason.
// Why: this is the only route that can make a claim Approved or Declined.
// ------------------------------------------------------------
staffRouter.post(
  '/claims/:id/decisions/resolve',
  requirePermission('decision:resolve'),
  validateBody(resolveDecisionSchema),
  asyncHandler(async (req, res) => {
    const { id } = parseOrThrow(claimIdParamsSchema, req.params);
    const answer = req.body as ResolveDecisionInput;
    const { user, claim } = await loadStaffClaim(req, res, id);
    const result = await resolveDecision({
      user,
      claim,
      answer,
      requestId: requestIdOf(res.locals),
    });
    res.json({ claim: result });
  }),
);
