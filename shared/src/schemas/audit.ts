/**
 * ============================================================
 * FILE: shared/src/schemas/audit.ts
 * PURPOSE: The rules for filtering and paging through the audit log, and for exporting it.
 * USED BY: the audit routes (server) and the audit screen (website).
 * HOW IT WORKS (plain English): 1) every filter is optional 2) values arrive from the URL as
 *   text, so numbers and dates are converted 3) a page is at most 100 entries (default 50)
 *   4) "cursor" means "continue after this entry", which stays correct even while new
 *   entries are being added 5) "actor" finds entries by the name of the person who acted (part of a
 *   name is enough) and "claimReference" matches part of a reference 6) the export uses the same
 *   filters but no paging: it is capped by the server instead.
 * RELATED REQUIREMENT: Section 5.4 (audit viewer with filters)
 * ============================================================
 */

import { z } from 'zod';
import { AUDIT_ACTIONS } from '../auditActions';
import { ROLES } from '../roles';

// ------------------------------------------------------------
// SECTION 1: Query parameters
// ------------------------------------------------------------
export const auditQuerySchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  actorRole: z.enum(ROLES).optional(),
  /** Part of the name of the person who acted. */
  actor: z.string().trim().max(60).optional(),
  claimReference: z.string().trim().max(30).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.coerce.number().int().positive().optional(),
});
export type AuditQuery = z.output<typeof auditQuerySchema>;

// ------------------------------------------------------------
// SECTION 2: Export parameters (the same filters, no paging)
// ------------------------------------------------------------
export const auditExportQuerySchema = auditQuerySchema.omit({ limit: true, cursor: true });
export type AuditExportQuery = z.output<typeof auditExportQuerySchema>;
