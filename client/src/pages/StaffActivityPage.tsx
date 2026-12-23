/**
 * ============================================================
 * FILE: client/src/pages/StaffActivityPage.tsx
 * PURPOSE: "My activity": what the signed-in officer or supervisor has done recently.
 * USED BY: client/src/AppRoutes.tsx (at /staff/activity).
 * HOW IT WORKS (plain English): 1) four tiles show this week's totals: all actions, status changes,
 *   documents opened and decisions 2) below, the latest 100 actions, newest first, grouped by day
 *   3) each line says what was done in plain words, links to the claim, and shows the time
 *   4) it only ever shows the signed-in person's OWN actions (the server enforces this), which
 *   makes it a personal record of their work and a fair check on accountability 5) sign-ins and
 *   sign-outs are left out because they are not claim work.
 * RELATED REQUIREMENT: Section 5.3 (my activity); Goal 4 (accountability)
 * ============================================================
 */

import { Link } from 'react-router';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { formatDate, formatDateTime } from '@/lib/format';
import { actionWords, cleanDetail } from '@/staff/activityWords';
import type { ActivityEntry, ActivityResponse } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: The weekly tiles
// ------------------------------------------------------------
const sum = (counts: Record<string, number>, actions: string[]): number =>
  actions.reduce((total, action) => total + (counts[action] ?? 0), 0);

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <li>
      <Card className="p-4">
        <p className="tabular text-display leading-none font-bold">{value}</p>
        <p className="mt-1 font-semibold">{label}</p>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 2: Grouping the list by day
// ------------------------------------------------------------
/** Keeps the server's order (newest first) and starts a new group whenever the date changes. */
function groupByDay(entries: ActivityEntry[]): { day: string; entries: ActivityEntry[] }[] {
  const groups: { day: string; entries: ActivityEntry[] }[] = [];
  for (const entry of entries) {
    const day = formatDate(entry.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------
export default function StaffActivityPage() {
  const { data, error, reload } = useStaffData<ActivityResponse>('/staff/activity');

  return (
    <div className="grid gap-6">
      <div>
        <p className="eyebrow">Staff workspace</p>
        <h1 className="text-h1">My activity</h1>
        <p className="mt-1 max-w-2xl text-ink/70">
          A record of what you have done on claims. Only you see this list; sign-ins are not shown.
        </p>
      </div>

      {data === undefined && error === undefined ? (
        <div role="status" aria-label="Loading your activity" className="grid gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : (
        <>
          <section aria-label="Your last 7 days">
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile
                label="Actions in 7 days"
                value={sum(data.lastSevenDays, Object.keys(data.lastSevenDays))}
              />
              <Tile label="Status changes" value={sum(data.lastSevenDays, ['STATUS_CHANGED'])} />
              <Tile
                label="Documents opened"
                value={sum(data.lastSevenDays, ['DOCUMENT_DOWNLOADED'])}
              />
              <Tile
                label="Decisions"
                value={sum(data.lastSevenDays, ['DECISION_RECOMMENDED', 'DECISION_CONFIRMED'])}
              />
            </ul>
          </section>

          {data.activity.length === 0 ? (
            <EmptyState
              icon="clock"
              title="Nothing here yet"
              description="When you take a claim, add a note or open a document, it will show up here."
              action={<LinkButton to="/staff/claims">Open the claims queue</LinkButton>}
            />
          ) : (
            <div className="grid gap-5">
              {groupByDay(data.activity).map((group) => (
                <section key={group.day} aria-label={group.day}>
                  <h2 className="ct-th mb-2">{group.day}</h2>
                  <ul className="grid gap-2">
                    {group.entries.map((entry) => (
                      <li key={entry.id}>
                        <Card className="flex flex-wrap items-baseline gap-x-4 gap-y-1 p-3 sm:p-4">
                          <p className="font-semibold">{actionWords(entry.action, entry.detail)}</p>
                          {entry.claimId ? (
                            <Link
                              to={`/staff/claims/${entry.claimId}`}
                              className="tabular font-mono font-semibold text-brand underline-offset-2 hover:underline"
                            >
                              {entry.claimReference ?? 'Open the claim'}
                            </Link>
                          ) : null}
                          <p className="text-sm text-ink/70 sm:ml-auto">
                            {formatDateTime(entry.createdAt)}
                          </p>
                          {cleanDetail(entry.detail) ? (
                            <p className="basis-full text-ink/80 wrap-break-word">
                              {cleanDetail(entry.detail)}
                            </p>
                          ) : null}
                        </Card>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
