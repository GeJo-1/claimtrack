/**
 * ============================================================
 * FILE: server/src/routes/claimTypeSettings.ts
 * PURPOSE: The administrator's claim type addresses: list the types with their checklists, edit a type's words,
 *   switch a type on or off for new claims, and add, edit, reorder and remove checklist items.
 * USED BY: server/src/app.ts (mounted at /api/claim-type-settings).
 * HOW IT WORKS (plain English): 1) EVERY route needs the "settings:manage" permission, which only
 *   administrators have, so everyone else gets a refusal that is written to the audit log 2) the routes only
 *   check the request and hand it to server/src/claimTypes/claimTypeSettings.ts, which holds the rules and
 *   writes the audit entries 3) this is separate from the PUBLIC read-only list at /api/claim-types (which
 *   customers and the landing page use and which shows only active types) 4) there is deliberately no route
 *   to create or delete a claim type.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist); Section 5.2 (role checks on every route)
 * ============================================================
 */

import {
  checklistItemParamsSchema,
  checklistItemSchema,
  checklistOrderSchema,
  claimTypeDetailsSchema,
  claimTypeParamsSchema,
  type ChecklistItemInput,
  type ChecklistOrderInput,
  type ClaimTypeDetailsInput,
} from '@claimtrack/shared';
import { Router } from 'express';
import {
  addItem,
  editItem,
  listClaimTypes,
  removeItem,
  reorderItems,
  setActive,
  updateDetails,
} from '../claimTypes/claimTypeSettings';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';

export const claimTypeSettingsRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

// ------------------------------------------------------------
// SECTION 1: The list
// ------------------------------------------------------------
claimTypeSettingsRouter.get(
  '/',
  requirePermission('settings:manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listClaimTypes());
  }),
);

// ------------------------------------------------------------
// SECTION 2: One claim type: its words, and on or off
// ------------------------------------------------------------
claimTypeSettingsRouter.put(
  '/:id',
  requirePermission('settings:manage'),
  validateBody(claimTypeDetailsSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(claimTypeParamsSchema, req.params);
    const input = req.body as ClaimTypeDetailsInput;
    res.json({ claimType: await updateDetails(admin, id, input, requestIdOf(res.locals)) });
  }),
);

claimTypeSettingsRouter.post(
  '/:id/activate',
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(claimTypeParamsSchema, req.params);
    res.json({ claimType: await setActive(admin, id, true, requestIdOf(res.locals)) });
  }),
);

claimTypeSettingsRouter.post(
  '/:id/deactivate',
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(claimTypeParamsSchema, req.params);
    res.json({ claimType: await setActive(admin, id, false, requestIdOf(res.locals)) });
  }),
);

// ------------------------------------------------------------
// SECTION 3: The checklist
// The "order" address is declared BEFORE the one with a document id, so "order" is never read as an id.
// ------------------------------------------------------------
claimTypeSettingsRouter.post(
  '/:id/documents',
  requirePermission('settings:manage'),
  validateBody(checklistItemSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(claimTypeParamsSchema, req.params);
    const input = req.body as ChecklistItemInput;
    res.status(201).json({ claimType: await addItem(admin, id, input, requestIdOf(res.locals)) });
  }),
);

claimTypeSettingsRouter.put(
  '/:id/documents/order',
  requirePermission('settings:manage'),
  validateBody(checklistOrderSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(claimTypeParamsSchema, req.params);
    const { ids } = req.body as ChecklistOrderInput;
    res.json({ claimType: await reorderItems(admin, id, ids, requestIdOf(res.locals)) });
  }),
);

claimTypeSettingsRouter.put(
  '/:id/documents/:documentId',
  requirePermission('settings:manage'),
  validateBody(checklistItemSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id, documentId } = parseOrThrow(checklistItemParamsSchema, req.params);
    const input = req.body as ChecklistItemInput;
    res.json({
      claimType: await editItem(admin, id, documentId, input, requestIdOf(res.locals)),
    });
  }),
);

claimTypeSettingsRouter.delete(
  '/:id/documents/:documentId',
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id, documentId } = parseOrThrow(checklistItemParamsSchema, req.params);
    res.json({ claimType: await removeItem(admin, id, documentId, requestIdOf(res.locals)) });
  }),
);
