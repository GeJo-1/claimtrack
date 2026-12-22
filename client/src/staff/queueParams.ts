/**
 * ============================================================
 * FILE: client/src/staff/queueParams.ts
 * PURPOSE: Turns the queue's filters into web-address text and back, and into the API address.
 * USED BY: the staff queue page, the work dashboard (links) and their tests.
 * HOW IT WORKS (plain English): 1) the queue's filters live in the web address (for example
 *   /staff/claims?status=UNDER_REVIEW&assignee=me) so a filtered view can be bookmarked, shared with
 *   a colleague and survives the Back button 2) anything in the address that is not on the allowed
 *   lists is ignored, never trusted 3) only values that differ from the defaults are written, so
 *   addresses stay short 4) changing a filter always returns to page 1 5) a few "views" (All, Open,
 *   Finished, Unassigned, Mine) are shortcuts for common filter combinations.
 * RELATED REQUIREMENT: Section 5.3 (filterable, sortable queue)
 * ============================================================
 */

import {
  CLAIM_STATUSES,
  STAFF_QUEUE_AGE_BUCKETS,
  STAFF_QUEUE_DEFAULT_PAGE_SIZE,
  STAFF_QUEUE_PRIORITIES,
  STAFF_QUEUE_SCOPES,
  STAFF_QUEUE_SORTS,
  type ClaimStatus,
} from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: The filter shape
// ------------------------------------------------------------
export type QueueSort = (typeof STAFF_QUEUE_SORTS)[number];
export type QueueAge = (typeof STAFF_QUEUE_AGE_BUCKETS)[number];
export type QueuePriority = (typeof STAFF_QUEUE_PRIORITIES)[number];
export type QueueScope = (typeof STAFF_QUEUE_SCOPES)[number];

/** Every filter. An empty text means "no filter". */
export type QueueFilters = {
  status: '' | ClaimStatus;
  type: string;
  /** "me", "unassigned" or an officer's id. */
  assignee: string;
  priority: '' | QueuePriority;
  age: '' | QueueAge;
  scope: QueueScope;
  q: string;
  sort: QueueSort;
  order: 'asc' | 'desc';
  page: number;
};

/** Statuses a staff member can filter on (drafts are never shown to staff). */
export const QUEUE_STATUSES: ClaimStatus[] = CLAIM_STATUSES.filter((status) => status !== 'DRAFT');

export const AGE_LABELS: Record<QueueAge, string> = {
  '0-3': '0 to 3 days',
  '4-7': '4 to 7 days',
  '8-14': '8 to 14 days',
  '15plus': '15 days or more',
};

export const PRIORITY_LABELS: Record<QueuePriority, string> = {
  HIGH: 'High',
  NORMAL: 'Normal',
  LOW: 'Low',
};

const DEFAULTS = { scope: 'all', sort: 'updated', order: 'desc' } as const;
const UUID_LIKE = /^[0-9a-f-]{36}$/i;

// ------------------------------------------------------------
// SECTION 2: Reading the web address
// ------------------------------------------------------------
/** Returns the value if it is on the allowed list, otherwise the fallback. */
function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

/** Takes the web address's search text; returns clean filters. Unknown or bad values are dropped. */
export function readFilters(params: URLSearchParams): QueueFilters {
  const assignee = params.get('assignee') ?? '';
  const page = Number.parseInt(params.get('page') ?? '', 10);

  return {
    status: pick(params.get('status'), QUEUE_STATUSES, '' as '' | ClaimStatus),
    type: (params.get('type') ?? '').slice(0, 40),
    assignee:
      assignee === 'me' || assignee === 'unassigned' || UUID_LIKE.test(assignee) ? assignee : '',
    priority: pick(params.get('priority'), STAFF_QUEUE_PRIORITIES, '' as '' | QueuePriority),
    age: pick(params.get('age'), STAFF_QUEUE_AGE_BUCKETS, '' as '' | QueueAge),
    scope: pick(params.get('scope'), STAFF_QUEUE_SCOPES, DEFAULTS.scope),
    q: (params.get('q') ?? '').trim().slice(0, 80),
    sort: pick(params.get('sort'), STAFF_QUEUE_SORTS, DEFAULTS.sort),
    order: pick(params.get('order'), ['asc', 'desc'] as const, DEFAULTS.order),
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, 10_000) : 1,
  };
}

// ------------------------------------------------------------
// SECTION 3: Writing it back
// ------------------------------------------------------------
/** Takes filters; returns web-address text containing only what differs from the defaults. */
export function toSearchParams(filters: QueueFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.type) params.set('type', filters.type);
  if (filters.assignee) params.set('assignee', filters.assignee);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.age) params.set('age', filters.age);
  if (filters.scope !== DEFAULTS.scope) params.set('scope', filters.scope);
  if (filters.q) params.set('q', filters.q);
  if (filters.sort !== DEFAULTS.sort) params.set('sort', filters.sort);
  if (filters.order !== DEFAULTS.order) params.set('order', filters.order);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params;
}

/** Takes filters and a page size; returns the API address for that page of the queue. */
export function queueApiPath(
  filters: QueueFilters,
  pageSize: number = STAFF_QUEUE_DEFAULT_PAGE_SIZE,
): string {
  const params = toSearchParams(filters);
  params.set('pageSize', String(pageSize));
  return `/staff/claims?${params.toString()}`;
}

/** Applies changes to the filters. Any change except a page change returns to page 1. */
export function applyChange(filters: QueueFilters, changes: Partial<QueueFilters>): QueueFilters {
  return { ...filters, page: 1, ...changes };
}

/** How many of the five drop-down filters are in use (for the "Filters" button on phones). */
export function activeFilterCount(filters: QueueFilters): number {
  return [filters.status, filters.type, filters.assignee, filters.priority, filters.age].filter(
    Boolean,
  ).length;
}

// ------------------------------------------------------------
// SECTION 4: Sorting
// ------------------------------------------------------------
const ASCENDING_FIRST: readonly QueueSort[] = ['reference', 'status'];

/** Clicking a column: the same column flips the direction, a new column starts in its natural one. */
export function nextSort(
  filters: QueueFilters,
  column: QueueSort,
): Pick<QueueFilters, 'sort' | 'order'> {
  if (filters.sort === column)
    return { sort: column, order: filters.order === 'asc' ? 'desc' : 'asc' };
  return { sort: column, order: ASCENDING_FIRST.includes(column) ? 'asc' : 'desc' };
}

/** The choices of the "Sort by" list (shown on phones; wide screens use the column headings). */
export const SORT_CHOICES: {
  value: string;
  label: string;
  sort: QueueSort;
  order: 'asc' | 'desc';
}[] = [
  { value: 'updated:desc', label: 'Recently updated', sort: 'updated', order: 'desc' },
  { value: 'submitted:asc', label: 'Waiting longest', sort: 'submitted', order: 'asc' },
  { value: 'submitted:desc', label: 'Newest submitted', sort: 'submitted', order: 'desc' },
  { value: 'priority:desc', label: 'Priority, high first', sort: 'priority', order: 'desc' },
  { value: 'status:asc', label: 'Status', sort: 'status', order: 'asc' },
  { value: 'reference:asc', label: 'Reference number', sort: 'reference', order: 'asc' },
];

// ------------------------------------------------------------
// SECTION 5: Views (shortcuts for common combinations)
// ------------------------------------------------------------
export type QueueView = 'all' | 'open' | 'finished' | 'unassigned' | 'mine';

const VIEW_CHANGES: Record<QueueView, Pick<QueueFilters, 'scope' | 'assignee'>> = {
  all: { scope: 'all', assignee: '' },
  open: { scope: 'open', assignee: '' },
  finished: { scope: 'finished', assignee: '' },
  unassigned: { scope: 'open', assignee: 'unassigned' },
  mine: { scope: 'open', assignee: 'me' },
};

/** What a view changes in the filters. */
export function viewChanges(view: QueueView): Pick<QueueFilters, 'scope' | 'assignee'> {
  return VIEW_CHANGES[view];
}

/** Which view the filters match exactly, or null. */
export function viewOf(filters: QueueFilters): QueueView | null {
  const views = Object.keys(VIEW_CHANGES) as QueueView[];
  return (
    views.find(
      (view) =>
        VIEW_CHANGES[view].scope === filters.scope &&
        VIEW_CHANGES[view].assignee === filters.assignee,
    ) ?? null
  );
}
