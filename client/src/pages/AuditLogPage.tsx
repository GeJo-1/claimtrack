/**
 * ============================================================
 * FILE: client/src/pages/AuditLogPage.tsx
 * PURPOSE: The audit log screen: who did what, when, to which claim, with filters and a CSV download.
 * USED BY: client/src/AppRoutes.tsx (at /manage/audit, for supervisors and administrators).
 * HOW IT WORKS (plain English): 1) the filter boxes (action, role, person, claim reference, from and to
 *   dates) only take effect when "Apply filters" is pressed, so the list does not jump while typing
 *   2) the newest 50 matching entries are shown, and "Load more" fetches the next 50 (the server hands
 *   back a bookmark, so the list stays correct even while new entries arrive) 3) "Download CSV" asks
 *   the server for a file made with exactly the same filters, so the file matches the screen
 *   4) entries are shown in plain words ("Status changed"), never raw codes 5) the page states plainly
 *   that entries cannot be edited or deleted, and that opening this screen is not itself logged
 *   6) supervisors can open the claim behind an entry; the administrator sees the same list without
 *   links, because administrators do not work on claims.
 * RELATED REQUIREMENT: Section 5.4 (audit trail viewer with filters); Section 5.5 (exports); Goal 4 (accountability)
 * ============================================================
 */

import { AUDIT_ACTION_LABELS, AUDIT_ACTIONS, ROLE_LABELS, ROLES } from '@claimtrack/shared';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DatePicker } from '@/components/DatePicker';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Input } from '@/components/Input';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import {
  auditFilterQuery,
  countAuditFilters,
  NO_AUDIT_FILTERS,
  type AuditFilters,
} from '@/manage/auditQuery';
import type { AuditEntry, AuditResponse } from '@/manage/types';
import { useStaffData } from '@/staff/useStaffData';

/** The look of a link that downloads a file (the server sends the file; no page change). */
const LINK_BUTTON =
  'ct-btn ct-btn--secondary inline-flex min-h-11 shrink-0 select-none items-center justify-center whitespace-nowrap px-4 font-semibold sm:px-5';

const PAGE_SIZE = 50;

// ------------------------------------------------------------
// SECTION 1: One entry
// ------------------------------------------------------------
function EntryRow({ entry, canOpen }: { entry: AuditEntry; canOpen: boolean }) {
  const claim = entry.claimReference ?? null;
  return (
    <li>
      <Card className="grid gap-x-4 gap-y-1 p-3 sm:grid-cols-[12rem_1fr] sm:p-4">
        <p className="text-sm text-ink/70">{formatDateTime(entry.createdAt)}</p>
        <div className="min-w-0">
          <p className="font-semibold">{AUDIT_ACTION_LABELS[entry.action]}</p>
          <p className="text-sm">
            {entry.actorLabel ?? 'System'}
            {entry.actorRole ? (
              <span className="text-ink/70"> · {ROLE_LABELS[entry.actorRole]}</span>
            ) : null}
            {claim ? (
              <>
                {' · '}
                {canOpen && entry.claimId ? (
                  <Link
                    to={`/staff/claims/${entry.claimId}`}
                    className="tabular font-mono font-semibold text-brand underline-offset-2 hover:underline"
                  >
                    {claim}
                  </Link>
                ) : (
                  <span className="tabular font-mono font-semibold">{claim}</span>
                )}
              </>
            ) : null}
          </p>
          {entry.detail ? (
            <p className="mt-1 wrap-break-word text-sm text-ink/80">{entry.detail}</p>
          ) : null}
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------
type MoreEntries = { key: string; entries: AuditEntry[]; nextCursor: number | null };

export default function AuditLogPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canOpenClaims = user?.role === 'SUPERVISOR';

  // What is typed in the boxes, and what has been applied (the list follows only the applied filters).
  const [draft, setDraft] = useState<AuditFilters>(NO_AUDIT_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(NO_AUDIT_FILTERS);
  const filterQuery = auditFilterQuery(applied);
  const firstPath = `/audit?${filterQuery}${filterQuery ? '&' : ''}limit=${PAGE_SIZE}`;
  const { data, loading, error, reload } = useStaffData<AuditResponse>(firstPath);

  // Pages fetched with "Load more". They belong to one set of filters (the key) and are ignored for any other.
  const [more, setMore] = useState<MoreEntries>();
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more && more.key === filterQuery ? more : undefined;

  const entries = data ? [...data.entries, ...(extra?.entries ?? [])] : [];
  const nextCursor = extra ? extra.nextCursor : (data?.nextCursor ?? null);

  const set = (change: Partial<AuditFilters>) => setDraft((current) => ({ ...current, ...change }));

  function apply(event: FormEvent) {
    event.preventDefault();
    setApplied(draft);
  }

  function clear() {
    setDraft(NO_AUDIT_FILTERS);
    setApplied(NO_AUDIT_FILTERS);
  }

  async function loadMore() {
    if (nextCursor === null) return;
    const key = filterQuery;
    setLoadingMore(true);
    try {
      const page = await api.get<AuditResponse>(
        `/audit?${filterQuery}${filterQuery ? '&' : ''}limit=${PAGE_SIZE}&cursor=${nextCursor}`,
      );
      setMore((previous) => ({
        key,
        entries: [...(previous && previous.key === key ? previous.entries : []), ...page.entries],
        nextCursor: page.nextCursor,
      }));
    } catch (problem) {
      toast.error(messageFor(problem));
    } finally {
      setLoadingMore(false);
    }
  }

  const filterCount = countAuditFilters(applied);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Management</p>
          <h1 className="text-h1">Audit log</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Who did what, and when. Entries are written by the system and cannot be edited or
            deleted.
          </p>
        </div>
        <a
          href={`/api/audit/export${filterQuery ? `?${filterQuery}` : ''}`}
          download
          className={LINK_BUTTON}
        >
          Download CSV
        </a>
      </div>

      <form onSubmit={apply} aria-label="Audit filters" className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select
            label="Action"
            value={draft.action}
            onChange={(event) => set({ action: event.target.value })}
          >
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {AUDIT_ACTION_LABELS[action]}
              </option>
            ))}
          </Select>
          <Select
            label="Role"
            value={draft.role}
            onChange={(event) => set({ role: event.target.value })}
          >
            <option value="">All roles</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
          <Input
            label="Person"
            hint="Part of a name is enough"
            value={draft.person}
            onChange={(event) => set({ person: event.target.value })}
            maxLength={60}
            autoComplete="off"
          />
          <Input
            label="Claim reference"
            hint="For example CLM-2026"
            value={draft.claim}
            onChange={(event) => set({ claim: event.target.value })}
            maxLength={30}
            autoComplete="off"
          />
          <DatePicker
            label="From"
            value={draft.from}
            max={draft.to || undefined}
            onChange={(from) => set({ from })}
          />
          <DatePicker
            label="To"
            value={draft.to}
            min={draft.from || undefined}
            onChange={(to) => set({ to })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">Apply filters</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={clear}
            disabled={filterCount === 0 && countAuditFilters(draft) === 0}
          >
            Clear filters
          </Button>
          <p className="text-sm text-ink/70">
            Dates cover whole days in UTC. Times below follow your device&apos;s clock; the CSV uses
            UTC.
          </p>
        </div>
      </form>

      {data === undefined && error === undefined ? (
        <div role="status" aria-label="Loading the audit log" className="grid gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon="search"
          title="No entries match"
          description={
            filterCount > 0
              ? 'Try removing a filter or widening the dates.'
              : 'Nothing has been recorded yet.'
          }
        />
      ) : (
        <section
          aria-label="Audit entries"
          className={loading ? 'opacity-60 transition-opacity' : undefined}
        >
          <ul className="grid gap-2">
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} canOpen={canOpenClaims} />
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink/70" role="status">
              Showing {entries.length} {entries.length === 1 ? 'entry' : 'entries'}, newest first.
            </p>
            {nextCursor !== null ? (
              <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()}>
                Load more
              </Button>
            ) : null}
          </div>
        </section>
      )}

      <p className="max-w-3xl text-sm text-ink/70">
        Opening this screen or downloading the file is not itself recorded in the log yet. That is a
        known limit of this prototype.
      </p>
    </div>
  );
}
