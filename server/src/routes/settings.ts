/**
 * ============================================================
 * FILE: server/src/routes/settings.ts
 * PURPOSE: The administrator's settings addresses: read the settings, change the NIC deadline rules, and add,
 *   edit or remove public holidays.
 * USED BY: server/src/app.ts (mounted at /api/settings).
 * HOW IT WORKS (plain English): 1) EVERY route needs the "settings:manage" permission, which only
 *   administrators have, so everyone else gets a refusal that is written to the audit log 2) the routes only
 *   check the request and hand it to server/src/settings/adminSettings.ts, which holds the rules and writes the
 *   audit entries 3) every reply is the whole settings (rules in force, defaults, holidays), so the screen can
 *   redraw at once.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, rules and holidays configurable; Section 5.2 (role checks on every route)
 * ============================================================
 */

import {
  holidayParamsSchema,
  holidaySchema,
  slaRulesSchema,
  type HolidayInput,
  type SlaRulesInput,
} from '@claimtrack/shared';
import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { requirePermission, requireUser } from '../middleware/authorize';
import { parseOrThrow, validateBody } from '../middleware/validate';
import {
  addHoliday,
  editHoliday,
  getSettings,
  removeHoliday,
  saveRules,
} from '../settings/adminSettings';

export const settingsRouter = Router();

const requestIdOf = (locals: Record<string, unknown>): string =>
  typeof locals.requestId === 'string' ? locals.requestId : 'unknown';

// ------------------------------------------------------------
// SECTION 1: Read
// ------------------------------------------------------------
settingsRouter.get(
  '/',
  requirePermission('settings:manage'),
  asyncHandler(async (_req, res) => {
    res.json(await getSettings());
  }),
);

// ------------------------------------------------------------
// SECTION 2: The deadline rules
// ------------------------------------------------------------
settingsRouter.put(
  '/sla-rules',
  requirePermission('settings:manage'),
  validateBody(slaRulesSchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const input = req.body as SlaRulesInput;
    res.json(await saveRules(admin, input, requestIdOf(res.locals)));
  }),
);

// ------------------------------------------------------------
// SECTION 3: Public holidays
// ------------------------------------------------------------
settingsRouter.post(
  '/holidays',
  requirePermission('settings:manage'),
  validateBody(holidaySchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const input = req.body as HolidayInput;
    res.status(201).json(await addHoliday(admin, input, requestIdOf(res.locals)));
  }),
);

settingsRouter.put(
  '/holidays/:id',
  requirePermission('settings:manage'),
  validateBody(holidaySchema),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(holidayParamsSchema, req.params);
    const input = req.body as HolidayInput;
    res.json(await editHoliday(admin, id, input, requestIdOf(res.locals)));
  }),
);

settingsRouter.delete(
  '/holidays/:id',
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const admin = requireUser(req);
    const { id } = parseOrThrow(holidayParamsSchema, req.params);
    res.json(await removeHoliday(admin, id, requestIdOf(res.locals)));
  }),
);
