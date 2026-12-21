/**
 * ============================================================
 * FILE: shared/src/schemas/staff.ts
 * PURPOSE: The rules for the staff work queue's filters, sorting and paging, and for assigning a claim.
 * USED BY: the staff routes (server) and, later, the queue screen (website, for the lists of choices).
 * HOW IT WORKS (plain English): 1) every filter is optional and arrives from the web address as text
 *   2) lists of allowed words (sort columns, age groups, priorities) live here once, so the server and
 *   the screen can never disagree 3) a page holds at most 100 claims (25 by default) 4) "assignee" is
 *   "me", "unassigned" or one officer's id 5) the search box text is cut to 80 characters.
 *   Anything not on a list is refused with a clear message instead of being guessed.
 * RELATED REQUIREMENT: Section 5.3 (filterable, sortable queue with search); Section 5.1 (validate every input)
 * ============================================================
 */

import { z } from 'zod';
import { CLAIM_STATUSES } from '../claimStatus';

// ------------------------------------------------------------
// SECTION 1: The lists of allowed words
// ------------------------------------------------------------
/** The columns the queue can be sorted by. */
export const STAFF_QUEUE_SORTS = [
  'updated',
  'submitted',
  'reference',
  'status',
  'priority',
] as const;

/** Age groups, counted in whole days since the claim was submitted ("15plus" means 15 days or more). */
export const STAFF_QUEUE_AGE_BUCKETS = ['0-3', '4-7', '8-14', '15plus'] as const;

/** How urgent a claim is. */
export const STAFF_QUEUE_PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const;

/** "open" = still needs work from the insurer; "finished" = declined, settled or closed. */
export const STAFF_QUEUE_SCOPES = ['all', 'open', 'finished'] as const;

export const STAFF_QUEUE_DEFAULT_PAGE_SIZE = 25;
export const STAFF_QUEUE_MAX_PAGE_SIZE = 100;

// ------------------------------------------------------------
// SECTION 2: The queue's web address options
// ------------------------------------------------------------
export const staffQueueQuerySchema = z.object({
  status: z.enum(CLAIM_STATUSES).optional(),
  /** A claim type code, such as MOTOR_OWN_DAMAGE. An unknown code simply finds nothing. */
  type: z.string().trim().min(1).max(40).optional(),
  assignee: z.union([z.enum(['me', 'unassigned']), z.string().uuid()]).optional(),
  priority: z.enum(STAFF_QUEUE_PRIORITIES).optional(),
  age: z.enum(STAFF_QUEUE_AGE_BUCKETS).optional(),
  scope: z.enum(STAFF_QUEUE_SCOPES).default('all'),
  /** Search by reference number or customer name. */
  q: z.string().trim().max(80).optional(),
  sort: z.enum(STAFF_QUEUE_SORTS).default('updated'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(STAFF_QUEUE_MAX_PAGE_SIZE)
    .default(STAFF_QUEUE_DEFAULT_PAGE_SIZE),
});
export type StaffQueueQuery = z.output<typeof staffQueueQuerySchema>;

// ------------------------------------------------------------
// SECTION 3: Assigning a claim
// ------------------------------------------------------------
/** The body of "assign this claim to an officer". */
export const assignClaimSchema = z.object({
  officerId: z.string().uuid('Please choose an officer.'),
});
export type AssignClaimInput = z.output<typeof assignClaimSchema>;
