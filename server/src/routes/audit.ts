/**
 * ============================================================
 * FILE: server/src/routes/audit.ts
 * PURPOSE: Lets supervisors and administrators READ the audit log (with filters, paging and a CSV export).
 * USED BY: server/src/app.ts (mounted at /api/audit).
 * HOW IT WORKS (plain English): 1) only roles with the "audit:view" permission get in 2) filters are
 *   checked, then turned into ONE database filter that the list and the export share, so the file always
 *   matches the screen 3) newest entries come first 4) "nextCursor" in the reply tells the caller how to
 *   fetch the next page 5) the export returns up to EXPORT_LIMIT of the newest matching entries as a CSV
 *   file, and says so in a header when more existed 6) the export leaves out the raw before/after values
 *   on purpose: it carries who, what, when and which claim, which is what an accountability review needs.
 *   There is deliberately NO route to add, edit or delete entries: they are written only by the server as
 *   part of real actions, and the database itself refuses to change or remove them.
 *   LIMITATION: viewing or exporting the log is not itself recorded (there is no audit action for it yet).
 * RELATED REQUIREMENT: Section 5.4 (audit trail viewer); Section 5.5 (exports); Goal 4 (accountability)
 * ============================================================
 */

import {
  AUDIT_ACTION_LABELS,
  auditExportQuerySchema,
  auditQuerySchema,
  ROLE_LABELS,
  type AuditExportQuery,
} from '@claimtrack/shared';
import { Router } from 'express';
import type { Prisma } from '../generated/prisma/client';
import { prisma } from '../db/prisma';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission } from '../middleware/authorize';
import { parseOrThrow } from '../middleware/validate';
import { toCsv } from '../reports/csv';

export const auditRouter = Router();

/** The most rows one export will contain. */
export const EXPORT_LIMIT = 5000;

// ------------------------------------------------------------
// SECTION 1: The shared filter
// ------------------------------------------------------------
/** Turns the filters into a database filter. Used by both the list and the export. */
function buildWhere(query: AuditExportQuery): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};
  if (query.action) where.action = query.action;
  if (query.actorRole) where.actorRole = query.actorRole;
  if (query.actor) where.actorLabel = { contains: query.actor, mode: 'insensitive' };
  if (query.claimReference)
    where.claimReference = { contains: query.claimReference, mode: 'insensitive' };
  if (query.from || query.to) {
    const range: { gte?: Date; lte?: Date } = {};
    if (query.from) range.gte = query.from;
    if (query.to) range.lte = query.to;
    where.createdAt = range;
  }
  return where;
}

// ------------------------------------------------------------
// SECTION 2: List audit entries
// ------------------------------------------------------------
auditRouter.get(
  '/',
  requirePermission('audit:view'),
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(auditQuerySchema, req.query);

    const where = buildWhere(query);
    if (query.cursor) where.id = { lt: query.cursor }; // continue after the last entry of the previous page

    // Fetch one extra row to learn whether another page exists.
    const rows = await prisma.auditLog.findMany({
      where,
      orderBy: { id: 'desc' },
      take: query.limit + 1,
    });
    const entries = rows.slice(0, query.limit);
    const nextCursor = rows.length > query.limit ? (entries.at(-1)?.id ?? null) : null;

    res.json({ entries, nextCursor });
  }),
);

// ------------------------------------------------------------
// SECTION 3: Export the same entries as a CSV file
// ------------------------------------------------------------
auditRouter.get(
  '/export',
  requirePermission('audit:view'),
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(auditExportQuerySchema, req.query);

    const rows = await prisma.auditLog.findMany({
      where: buildWhere(query),
      orderBy: { id: 'desc' },
      take: EXPORT_LIMIT + 1,
      select: {
        createdAt: true,
        action: true,
        actorLabel: true,
        actorRole: true,
        claimReference: true,
        detail: true,
      },
    });
    const kept = rows.slice(0, EXPORT_LIMIT);

    const file = toCsv(
      ['Time (UTC)', 'Action', 'Who', 'Role', 'Claim', 'Detail'],
      kept.map((row) => [
        row.createdAt.toISOString(),
        AUDIT_ACTION_LABELS[row.action],
        row.actorLabel ?? 'System',
        row.actorRole ? ROLE_LABELS[row.actorRole] : '',
        row.claimReference ?? '',
        row.detail ?? '',
      ]),
    );

    res
      .status(200)
      .type('text/csv; charset=utf-8')
      .set(
        'Content-Disposition',
        `attachment; filename="claimtrack-audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      )
      .set('Cache-Control', 'private, no-store')
      .set('X-Export-Truncated', rows.length > EXPORT_LIMIT ? 'true' : 'false')
      .send(file);
  }),
);
