/**
 * ============================================================
 * FILE: server/src/auth/claimAccess.ts
 * PURPOSE: Decides WHICH claims a person may see. This is the ownership rule.
 * USED BY: server/src/routes/claims.ts (and every later claim route).
 * HOW IT WORKS (plain English): 1) a customer's "view" is only the claims whose owner is them
 *   2) staff see every submitted claim, never anyone's unfinished draft 3) the rule is added to
 *   the DATABASE QUERY itself, so a claim you may not see is never even loaded. That is safer
 *   than loading it and then checking.
 * RELATED REQUIREMENT: Section 5.2 (customers see only their own claims)
 * ============================================================
 */

import { can, type AuthUser } from '@claimtrack/shared';
import type { Prisma } from '../generated/prisma/client';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
export type ClaimViewer = { kind: 'staff' } | { kind: 'customer'; userId: string };

// ------------------------------------------------------------
// SECTION 2: What kind of viewer is this person?
// ------------------------------------------------------------
/** Returns the person's claim view, or null if their role has no claim access at all. */
export function claimViewerFor(user: AuthUser): ClaimViewer | null {
  if (can(user.role, 'claim:view:any')) return { kind: 'staff' };
  if (can(user.role, 'claim:view:own')) return { kind: 'customer', userId: user.id };
  return null;
}

// ------------------------------------------------------------
// SECTION 3: The database filter
// ------------------------------------------------------------
/** Returns the filter that limits a claims query to what this viewer may see. */
export function claimScope(viewer: ClaimViewer): Prisma.ClaimWhereInput {
  return viewer.kind === 'staff' ? { status: { not: 'DRAFT' } } : { customerId: viewer.userId };
}
