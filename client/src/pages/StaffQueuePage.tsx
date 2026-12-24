/**
 * ============================================================
 * FILE: client/src/pages/StaffQueuePage.tsx
 * PURPOSE: The claims work queue: every submitted claim, with filters, sorting, search and paging.
 * USED BY: client/src/AppRoutes.tsx (at /staff/claims).
 * HOW IT WORKS (plain English): 1) five quick views with live counts (All, Open, Finished,
 *   Unassigned, Mine) 2) a search box (reference number or customer name) and drop-down filters
 *   for status, type, who has it, priority and age 3) click a column heading to sort, or use the
 *   "Sort by" list on phones 4) every choice is kept in the web address, so a view can be
 *   bookmarked, shared and survives the Back button 5) the table is drawn with plain ARIA roles
 *   so screen readers read it as a table, yet on phones each row becomes a card 6) unassigned open
 *   claims have a "Take" button 7) while a new page loads the old rows stay visible, faded, so
 *   filtering feels instant 8) 25 claims per page.
 *   A slot for the NIC deadline ring is left in each row for Stage 6.
 * RELATED REQUIREMENT: Section 5.3 (queue: filter, sort, search, assign to me); Goal 2 (accessibility)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  CLAIM_STATUS_LABELS,
  OPEN_STATUSES,
  STAFF_QUEUE_DEFAULT_PAGE_SIZE,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { LinkButton } from '@/components/LinkButton';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import type { ClaimTypeInfo } from '@/claims/types';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';
import { ageLabel, fullName } from '@/staff/format';
import { PriorityTag } from '@/staff/PriorityTag';
import {
  activeFilterCount,
  AGE_LABELS,
  applyChange,
  nextSort,
  PRIORITY_LABELS,
  QUEUE_STATUSES,
  queueApiPath,
  readFilters,
  SORT_CHOICES,
  toSearchParams,
  viewChanges,
  viewOf,
  type QueueFilters,
  type QueueSort,
  type QueueView,
} from '@/staff/queueParams';
import { TakeButton } from '@/staff/TakeButton';
import type { OfficerInfo, QueueClaim, QueueResponse, QueueTotals } from '@/staff/types';
import { SlaBadge } from '@/sla/SlaBadge';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Layout of one row
// What it does: the column widths on wide screens (phones stack the cells instead).
// ------------------------------------------------------------
const ROW_GRID =
  'grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,0.7fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_5.5rem] md:items-center md:gap-x-4';

/** The small caption that names a cell on phones (wide screens have column headings instead). */
function CellLabel({ children }: { children: string }) {
  return (
    <span className="mb-0.5 block text-xs font-semibold uppercase text-ink/70 md:hidden">
      {children}
    </span>
  );
}

// ------------------------------------------------------------
// SECTION 2: Views with counts
// ------------------------------------------------------------
function viewCounts(totals: QueueTotals): Record<QueueView, number> {
  const open = OPEN_STATUSES.reduce((sum, status) => sum + (totals.byStatus[status] ?? 0), 0);
  return {
    all: totals.all,
    open,
    finished: Math.max(totals.all - open, 0),
    unassigned: totals.unassigned,
    mine: totals.mine,
  };
}

const VIEW_LABELS: { key: QueueView; label: string }[] = [
  { key: 'all', label: 'All claims' },
  { key: 'open', label: 'Open' },
  { key: 'finished', label: 'Finished' },
  { key: 'unassigned', label: 'Unassigned' },
  { key: 'mine', label: 'Assigned to me' },
];

// ------------------------------------------------------------
// SECTION 3: The search box
// What it does: a form with its own text. It is given a "key" equal to the searched text, so it
//   starts fresh whenever the web address changes (for example with the Back button).
// ------------------------------------------------------------
function SearchBox({ initial, onSearch }: { initial: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState(initial);

  function submit(event: FormEvent): void {
    event.preventDefault();
    onSearch(text.trim());
  }

  return (
    <form role="search" onSubmit={submit} className="flex flex-1 items-end gap-2">
      <Input
        label="Search claims"
        type="search"
        value={text}
        maxLength={80}
        placeholder="Reference number or customer name"
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="secondary" icon="search">
        Search
      </Button>
      {initial ? (
        <Button
          variant="ghost"
          onClick={() => {
            setText('');
            onSearch('');
          }}
        >
          Clear
        </Button>
      ) : null}
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 4: A sortable column heading
// ------------------------------------------------------------
function SortHeader({
  column,
  children,
  filters,
  onSort,
}: {
  column: QueueSort;
  children: string;
  filters: QueueFilters;
  onSort: (column: QueueSort) => void;
}) {
  const active = filters.sort === column;
  const ascending = filters.order === 'asc';
  return (
    <div role="columnheader" aria-sort={active ? (ascending ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className="inline-flex min-h-11 items-center gap-1 rounded-card font-semibold hover:text-brand"
      >
        {children}
        <Icon
          name={active && ascending ? 'caretUp' : 'caretDown'}
          size={16}
          className={active ? 'text-brand' : 'opacity-30'}
        />
      </button>
    </div>
  );
}

// ------------------------------------------------------------
// SECTION 5: One claim row
// ------------------------------------------------------------
function ClaimRow({ claim, onChanged }: { claim: QueueClaim; onChanged: () => void }) {
  const finished = !OPEN_STATUSES.includes(claim.status);
  const canTake = claim.assignedOfficer === null && !finished;

  return (
    <div
      role="row"
      className={cn(
        ROW_GRID,
        'rounded-card border border-line bg-card p-4 shadow-rest',
        'md:rounded-none md:border-0 md:border-b md:px-3 md:py-2.5 md:shadow-none md:hover:bg-ink/[0.03]',
      )}
    >
      <div role="cell" className="col-span-2 min-w-0 md:col-span-1">
        <Link
          to={`/staff/claims/${claim.id}`}
          className="tabular font-mono text-base font-semibold text-brand underline-offset-2 hover:underline"
        >
          {claim.reference ?? 'No reference'}
        </Link>
        <p className="truncate text-sm text-ink/70">{claim.claimType.name}</p>
      </div>

      <div role="cell" className="col-span-2 min-w-0 md:col-span-1">
        <CellLabel>Customer</CellLabel>
        <span className="wrap-break-word">{fullName(claim.customer)}</span>
      </div>

      <div role="cell" className="min-w-0">
        <CellLabel>Status</CellLabel>
        <StatusPill status={claim.status} />
      </div>

      <div role="cell">
        <CellLabel>Priority</CellLabel>
        <PriorityTag priority={claim.priority} />
      </div>

      <div role="cell" className="min-w-0">
        <CellLabel>Assigned to</CellLabel>
        {claim.assignedOfficer ? (
          <span className="wrap-break-word">{fullName(claim.assignedOfficer)}</span>
        ) : (
          <span className="text-ink/70 italic">Unassigned</span>
        )}
      </div>

      <div role="cell" className="min-w-0">
        <CellLabel>Submitted</CellLabel>
        <span className="block">{claim.submittedAt ? formatDate(claim.submittedAt) : '-'}</span>
        <span className="block text-sm text-ink/70">{ageLabel(claim.ageDays)}</span>
        {/* The NIC deadline ring, only for claims that have a deadline running. */}
        {claim.sla ? (
          <div className="mt-1.5">
            <SlaBadge clock={claim.sla} compact />
          </div>
        ) : null}
      </div>

      <div role="cell" className="col-span-2 flex md:col-span-1 md:justify-end">
        {canTake ? (
          <TakeButton claimId={claim.id} reference={claim.reference} onDone={onChanged} />
        ) : (
          <LinkButton
            to={`/staff/claims/${claim.id}`}
            variant="secondary"
            aria-label={`Open ${claim.reference ?? 'this claim'}`}
          >
            Open
          </LinkButton>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// SECTION 6: The page
// ------------------------------------------------------------

/** Draws the claims work queue. */
export default function StaffQueuePage() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const queue = useStaffData<QueueResponse>(queueApiPath(filters));
  const officers = useStaffData<{ officers: OfficerInfo[] }>('/staff/officers');
  const types = useApiData<{ claimTypes: ClaimTypeInfo[] }>('/claim-types');
  const [showFilters, setShowFilters] = useState(false);

  /** Applies a change to the filters by rewriting the web address. */
  function update(changes: Partial<QueueFilters>): void {
    setParams(toSearchParams(applyChange(filters, changes)), { replace: true });
  }

  const data = queue.data;
  const totals = data?.totals;
  const counts = totals ? viewCounts(totals) : undefined;
  const activeView = viewOf(filters);
  const filterCount = activeFilterCount(filters);
  const pageSize = data?.pageSize ?? STAFF_QUEUE_DEFAULT_PAGE_SIZE;
  const pages = data ? Math.max(Math.ceil(data.total / pageSize), 1) : 1;
  const firstShown = data && data.claims.length > 0 ? (data.page - 1) * pageSize + 1 : 0;
  const lastShown = data ? firstShown + data.claims.length - Math.min(data.claims.length, 1) : 0;

  const sortValue = `${filters.sort}:${filters.order}`;
  const knownSort = SORT_CHOICES.some((choice) => choice.value === sortValue);

  const hasFilters = filterCount > 0 || filters.q !== '' || filters.scope !== 'all';

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Staff workspace</p>
          <h1 className="text-h1">Claims queue</h1>
        </div>
        {data ? (
          <p role="status" className="text-ink/70">
            {data.total === 0
              ? 'No claims match'
              : `Showing ${firstShown} to ${lastShown} of ${data.total} claims`}
          </p>
        ) : null}
      </div>

      {/* Quick views */}
      <div role="group" aria-label="Quick views" className="mt-5 flex flex-wrap gap-2">
        {VIEW_LABELS.map((view) => (
          <Button
            key={view.key}
            variant={activeView === view.key ? 'primary' : 'secondary'}
            aria-pressed={activeView === view.key}
            onClick={() => update(viewChanges(view.key))}
          >
            {view.label}
            {counts ? ` (${counts[view.key]})` : ''}
          </Button>
        ))}
      </div>

      {/* Search, sort (phones) and filters */}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <SearchBox key={filters.q} initial={filters.q} onSearch={(text) => update({ q: text })} />
        <Select
          label="Sort by"
          value={sortValue}
          className="w-full md:hidden"
          onChange={(event) => {
            const choice = SORT_CHOICES.find((item) => item.value === event.target.value);
            if (choice) update({ sort: choice.sort, order: choice.order });
          }}
        >
          {knownSort ? null : <option value={sortValue}>Custom order</option>}
          {SORT_CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </Select>
        <Button
          variant="secondary"
          icon="queue"
          aria-expanded={showFilters}
          aria-controls="queue-filters"
          className="md:hidden"
          onClick={() => setShowFilters((value) => !value)}
        >
          Filters{filterCount > 0 ? ` (${filterCount})` : ''}
        </Button>
      </div>

      <div
        id="queue-filters"
        role="group"
        aria-label="Filters"
        className={cn(
          'mt-3 grid-cols-1 gap-3 sm:grid-cols-2 md:grid md:grid-cols-5',
          showFilters ? 'grid' : 'hidden',
        )}
      >
        <Select
          label="Status"
          value={filters.status}
          onChange={(event) => {
            const value = QUEUE_STATUSES.find((status) => status === event.target.value);
            update({ status: value ?? '' });
          }}
        >
          <option value="">Any status</option>
          {QUEUE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {CLAIM_STATUS_LABELS[status]}
            </option>
          ))}
        </Select>

        <Select
          label="Claim type"
          value={filters.type}
          onChange={(event) => update({ type: event.target.value })}
        >
          <option value="">Any type</option>
          {(types.data?.claimTypes ?? []).map((type) => (
            <option key={type.code} value={type.code}>
              {type.name}
            </option>
          ))}
        </Select>

        <Select
          label="Assigned to"
          value={filters.assignee}
          onChange={(event) => update({ assignee: event.target.value })}
        >
          <option value="">Anyone</option>
          <option value="me">Me</option>
          <option value="unassigned">Unassigned</option>
          {(officers.data?.officers ?? []).map((officer) => (
            <option key={officer.id} value={officer.id}>
              {fullName(officer)} ({officer.openClaims} open)
            </option>
          ))}
        </Select>

        <Select
          label="Priority"
          value={filters.priority}
          onChange={(event) => {
            const value = (['HIGH', 'NORMAL', 'LOW'] as const).find(
              (item) => item === event.target.value,
            );
            update({ priority: value ?? '' });
          }}
        >
          <option value="">Any priority</option>
          {(Object.keys(PRIORITY_LABELS) as (keyof typeof PRIORITY_LABELS)[]).map((key) => (
            <option key={key} value={key}>
              {PRIORITY_LABELS[key]}
            </option>
          ))}
        </Select>

        <Select
          label="Time since submitted"
          value={filters.age}
          onChange={(event) => {
            const value = (Object.keys(AGE_LABELS) as (keyof typeof AGE_LABELS)[]).find(
              (key) => key === event.target.value,
            );
            update({ age: value ?? '' });
          }}
        >
          <option value="">Any time</option>
          {(Object.keys(AGE_LABELS) as (keyof typeof AGE_LABELS)[]).map((key) => (
            <option key={key} value={key}>
              {AGE_LABELS[key]}
            </option>
          ))}
        </Select>
      </div>

      {hasFilters ? (
        <div className="mt-3">
          <Button
            variant="ghost"
            onClick={() => setParams(new URLSearchParams(), { replace: true })}
          >
            Clear all filters
          </Button>
        </div>
      ) : null}

      {/* The table */}
      <div className="mt-5">
        {data === undefined && queue.loading ? (
          <div role="status" aria-label="Loading claims" className="grid gap-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-20" />
            ))}
          </div>
        ) : data === undefined ? (
          <ErrorState onRetry={queue.reload} />
        ) : (
          <>
            {queue.error ? (
              <p
                role="alert"
                className="mb-3 flex flex-wrap items-center gap-3 rounded-card border border-danger/40 bg-danger/10 p-3 text-danger"
              >
                <Icon name="warning" weight="duotone" />
                <span className="font-medium">
                  We could not refresh the list. These rows may be out of date.
                </span>
                <Button variant="secondary" onClick={queue.reload}>
                  Try again
                </Button>
              </p>
            ) : null}

            {data.total === 0 ? (
              <EmptyState
                icon="search"
                title={hasFilters ? 'No claims match these filters' : 'No submitted claims yet'}
                description={
                  hasFilters
                    ? 'Try removing a filter or searching for something else.'
                    : 'Claims appear here as soon as customers submit them.'
                }
                action={
                  hasFilters ? (
                    <Button onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                      Clear all filters
                    </Button>
                  ) : undefined
                }
              />
            ) : data.claims.length === 0 ? (
              <EmptyState
                icon="search"
                title="This page is empty"
                description="There are fewer claims than this page number expects."
                action={<Button onClick={() => update({ page: 1 })}>Go to the first page</Button>}
              />
            ) : (
              <div
                role="table"
                aria-label="Claims"
                aria-busy={queue.loading || undefined}
                className={cn('transition-opacity', queue.loading ? 'opacity-60' : undefined)}
              >
                <div
                  role="rowgroup"
                  className="ct-surface max-md:hidden md:sticky md:top-17 md:z-10 md:rounded-t-card md:shadow-rest"
                >
                  <div role="row" className={cn(ROW_GRID, 'ct-th px-3')}>
                    <SortHeader
                      column="reference"
                      filters={filters}
                      onSort={(c) => update(nextSort(filters, c))}
                    >
                      Claim
                    </SortHeader>
                    <div role="columnheader" className="font-semibold">
                      Customer
                    </div>
                    <SortHeader
                      column="status"
                      filters={filters}
                      onSort={(c) => update(nextSort(filters, c))}
                    >
                      Status
                    </SortHeader>
                    <SortHeader
                      column="priority"
                      filters={filters}
                      onSort={(c) => update(nextSort(filters, c))}
                    >
                      Priority
                    </SortHeader>
                    <div role="columnheader" className="font-semibold">
                      Assigned to
                    </div>
                    <SortHeader
                      column="submitted"
                      filters={filters}
                      onSort={(c) => update(nextSort(filters, c))}
                    >
                      Submitted
                    </SortHeader>
                    <div role="columnheader">
                      <span className="sr-only">Actions</span>
                    </div>
                  </div>
                </div>
                <div
                  role="rowgroup"
                  className="grid gap-3 md:gap-0 md:rounded-b-card md:border md:border-t-0 md:border-line md:bg-card md:shadow-rest"
                >
                  {data.claims.map((claim) => (
                    <ClaimRow key={claim.id} claim={claim} onChanged={queue.reload} />
                  ))}
                </div>
              </div>
            )}

            {/* Paging */}
            {pages > 1 ? (
              <nav
                aria-label="Pages"
                className="mt-4 flex flex-wrap items-center justify-between gap-3"
              >
                <Button
                  variant="secondary"
                  disabled={data.page <= 1}
                  onClick={() => update({ page: data.page - 1 })}
                >
                  Previous
                </Button>
                <p className="text-ink/70">
                  Page {data.page} of {pages}
                </p>
                <Button
                  variant="secondary"
                  disabled={data.page >= pages}
                  onClick={() => update({ page: data.page + 1 })}
                >
                  Next
                </Button>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
