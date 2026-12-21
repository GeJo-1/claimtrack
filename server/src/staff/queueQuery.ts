/**
 * ============================================================
 * FILE: server/src/staff/queueQuery.ts
 * PURPOSE: Turns the queue's filters and sort choice into a database query.
 * USED BY: server/src/routes/staff.ts (the work queue) and its tests.
 * HOW IT WORKS (plain English): 1) every filter the staff member chose becomes one condition, and a
 *   claim must meet ALL of them 2) drafts are never included (staff never see unfinished claims)
 *   3) the search box is split into words (at most 5); each word must appear in the reference
 *   number or in the customer's first or last name, so "kojo appiah" and "CT-2026" both work
 *   4) an age group such as "4-7" means the claim was submitted 4 to 7 whole days ago
 *   5) sorting always ends with the claim's id, so two claims with the same value keep a fixed
 *   order and paging never repeats or skips a claim.
 * RELATED REQUIREMENT: Section 5.3 (staff queue: filter, sort, search)
 * ============================================================
 */

import { OPEN_STATUSES, type StaffQueueQuery, STAFF_QUEUE_AGE_BUCKETS } from '@claimtrack/shared';
import { claimScope } from '../auth/claimAccess';
import type { Prisma } from '../generated/prisma/client';

const DAY_MS = 86_400_000;

// ------------------------------------------------------------
// SECTION 1: Age groups
// ------------------------------------------------------------
/** The submitted-at range for an age group. "gt" and "lte" are the exclusive and inclusive ends. */
export function ageBucketRange(
  bucket: (typeof STAFF_QUEUE_AGE_BUCKETS)[number],
  now: Date = new Date(),
): { gt?: Date; lte?: Date } {
  const daysAgo = (days: number): Date => new Date(now.getTime() - days * DAY_MS);
  switch (bucket) {
    case '0-3':
      return { gt: daysAgo(4) }; // younger than 4 days
    case '4-7':
      return { gt: daysAgo(8), lte: daysAgo(4) };
    case '8-14':
      return { gt: daysAgo(15), lte: daysAgo(8) };
    case '15plus':
      return { lte: daysAgo(15) };
  }
}

// ------------------------------------------------------------
// SECTION 2: The search box
// ------------------------------------------------------------
/** Splits the search text into at most 5 words. */
export function searchTokens(q: string | undefined): string[] {
  return (q ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
}

// ------------------------------------------------------------
// SECTION 3: The filter
// ------------------------------------------------------------
/** Takes the cleaned query, the signed-in staff member's id and "now"; returns the database filter. */
export function buildQueueWhere(
  query: StaffQueueQuery,
  userId: string,
  now: Date = new Date(),
): Prisma.ClaimWhereInput {
  const all: Prisma.ClaimWhereInput[] = [claimScope({ kind: 'staff' })];

  if (query.scope === 'open') all.push({ status: { in: [...OPEN_STATUSES] } });
  if (query.scope === 'finished') all.push({ status: { notIn: ['DRAFT', ...OPEN_STATUSES] } });
  if (query.status) all.push({ status: query.status });
  if (query.type) all.push({ claimType: { code: query.type } });
  if (query.priority) all.push({ priority: query.priority });
  if (query.age) all.push({ submittedAt: ageBucketRange(query.age, now) });

  if (query.assignee === 'unassigned') all.push({ assignedOfficerId: null });
  else if (query.assignee === 'me') all.push({ assignedOfficerId: userId });
  else if (query.assignee) all.push({ assignedOfficerId: query.assignee });

  for (const word of searchTokens(query.q)) {
    all.push({
      OR: [
        { reference: { contains: word, mode: 'insensitive' } },
        { customer: { firstName: { contains: word, mode: 'insensitive' } } },
        { customer: { lastName: { contains: word, mode: 'insensitive' } } },
      ],
    });
  }

  return { AND: all };
}

// ------------------------------------------------------------
// SECTION 4: The sort order
// ------------------------------------------------------------
/** Takes the chosen column and direction; returns the database sort, ending with the id. */
export function buildQueueOrderBy(
  sort: StaffQueueQuery['sort'],
  order: StaffQueueQuery['order'],
): Prisma.ClaimOrderByWithRelationInput[] {
  const column: Prisma.ClaimOrderByWithRelationInput =
    sort === 'submitted'
      ? { submittedAt: order }
      : sort === 'reference'
        ? { reference: order }
        : sort === 'status'
          ? { status: order }
          : sort === 'priority'
            ? { priority: order }
            : { statusChangedAt: order };
  return [column, { id: 'asc' }];
}
