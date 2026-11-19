/**
 * ============================================================
 * FILE: server/src/routes/audit.ts
 * PURPOSE: Lets supervisors and administrators READ the audit log, with filters and paging.
 * USED BY: server/src/app.ts (mounted at /api/audit).
 * HOW IT WORKS (plain English): 1) only roles with the "audit:view" permission get in 2) filters are
 *   checked, then turned into a database query 3) newest entries come first 4) "nextCursor" in the
 *   reply tells the caller how to fetch the next page. There is deliberately NO route to add, edit or
 *   delete entries: they are written only by the server as part of real actions, and the database
 *   itself refuses to change or remove them.
 *   LIMITATION: viewing the log is not itself recorded (there is no audit action for it yet).
 * RELATED REQUIREMENT: Section 5.4 (audit trail viewer); Goal 4 (accountability)
 * ============================================================
 */

import { auditQuerySchema } from '@claimtrack/shared';
import { Router } from 'express';
import type { Prisma } from '../generated/prisma/client';
import { prisma } from '../db/prisma';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission } from '../middleware/authorize';
import { parseOrThrow } from '../middleware/validate';

export const auditRouter = Router();

// ------------------------------------------------------------
// SECTION 1: List audit entries
// ------------------------------------------------------------
auditRouter.get(
  '/',
  requirePermission('audit:view'),
  asyncHandler(async (req, res) => {
    const query = parseOrThrow(auditQuerySchema, req.query);

    // Build the database filter from whichever filters were supplied.
    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) where.action = query.action;
    if (query.actorRole) where.actorRole = query.actorRole;
    if (query.claimReference) where.claimReference = query.claimReference;
    if (query.from || query.to) {
      const range: { gte?: Date; lte?: Date } = {};
      if (query.from) range.gte = query.from;
      if (query.to) range.lte = query.to;
      where.createdAt = range;
    }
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
