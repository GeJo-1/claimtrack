/**
 * ============================================================
 * FILE: server/src/routes/claimTypes.ts
 * PURPOSE: Lists the types of claim and the documents each one needs.
 * USED BY: server/src/app.ts (mounted at /api/claim-types).
 * HOW IT WORKS (plain English): public and read-only. It contains no personal data, so the
 *   landing page can show it to visitors who are not signed in. Only active types are listed.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist)
 * ============================================================
 */

import { Router } from 'express';
import { prisma } from '../db/prisma';
import { asyncHandler } from '../middleware/asyncHandler';

export const claimTypesRouter = Router();

// ------------------------------------------------------------
// SECTION 1: List
// ------------------------------------------------------------
claimTypesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const claimTypes = await prisma.claimType.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        code: true,
        name: true,
        description: true,
        icon: true,
        requiredDocuments: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, description: true, isRequired: true },
        },
      },
    });
    res.json({ claimTypes });
  }),
);
