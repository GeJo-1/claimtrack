/**
 * ============================================================
 * FILE: client/src/pages/SlaMonitorPage.tsx
 * PURPOSE: The SLA and risk monitor: every claim with a NIC deadline running, grouped by days left.
 * USED BY: client/src/AppRoutes.tsx (at /manage/sla, for supervisors and administrators).
 * HOW IT WORKS (plain English): 1) the server works out each claim's deadline clock (from the date
 *   liability was admitted, or the date the discharge voucher was signed) using the rules and
 *   holiday list kept in one place 2) this page groups the claims: overdue, due today, then 1 day,
 *   2 days, and 3 or more days left 3) each row shows the ring and its words, what the claim waits for,
 *   who holds it and its status 4) the rules in force are written at the top, so nobody has to guess
 *   what "3 days" means 5) supervisors can open the claim; the administrator sees the same list
 *   without links, because administrators do not work on claims.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock; Section 7 (SLA and risk monitor at /manage/sla)
 * ============================================================
 */

import { Link } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { formatDateTime } from '@/lib/format';
import type { SlaMonitorClaim, SlaMonitorData } from '@/manage/types';
import { SlaBadge } from '@/sla/SlaBadge';
import { PriorityTag } from '@/staff/PriorityTag';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Grouping by days left
// ------------------------------------------------------------
type Group = { key: string; title: string; claims: SlaMonitorClaim[] };

/** The claims arrive nearest-deadline first; this keeps that order inside each group. */
function groupClaims(claims: SlaMonitorClaim[]): Group[] {
  const groups: Group[] = [
    { key: 'overdue', title: 'Overdue', claims: [] },
    { key: 'today', title: 'Due today', claims: [] },
    { key: 'one', title: '1 day left', claims: [] },
    { key: 'two', title: '2 days left', claims: [] },
    { key: 'more', title: '3 or more days left', claims: [] },
  ];
  for (const claim of claims) {
    const left = claim.sla.daysLeft;
    const index = left < 0 ? 0 : left === 0 ? 1 : left === 1 ? 2 : left === 2 ? 3 : 4;
    groups[index]?.claims.push(claim);
  }
  return groups.filter((group) => group.claims.length > 0);
}

const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/** The rules in plain sentences, taken from what the server actually used. */
function ruleSentences(rules: SlaMonitorData['rules'], holidayCount: number): string[] {
  const dayType = rules.dischargeVoucherDayType === 'working' ? 'working days' : 'calendar days';
  const days = [...rules.workingWeekdays]
    .sort((a, b) => a - b)
    .map((day) => WEEKDAY_NAMES[day - 1] ?? '')
    .filter(Boolean);
  return [
    `Discharge voucher: ${rules.dischargeVoucherDays} ${dayType} after liability is admitted.`,
    `Payment: ${rules.paymentWorkingDays} working days after the voucher is signed.`,
    `Amber when ${rules.amberWhenDaysLeft} days or fewer are left, red when ${rules.redWhenDaysLeft} or fewer.`,
    `Working days are ${days.join(', ')}; ${holidayCount} public ${holidayCount === 1 ? 'holiday is' : 'holidays are'} skipped.`,
  ];
}

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------
export default function SlaMonitorPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useStaffData<SlaMonitorData>('/staff/sla');
  const canOpenClaims = user?.role === 'SUPERVISOR';

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Management</p>
          <h1 className="text-h1">SLA and risk monitor</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Claims with a NIC deadline running, the nearest deadline first.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data ? (
            <p className="text-sm text-ink/70">Updated {formatDateTime(data.generatedAt)}</p>
          ) : null}
          <Button variant="secondary" loading={data !== undefined && loading} onClick={reload}>
            Refresh
          </Button>
        </div>
      </div>

      {data === undefined && error === undefined ? (
        <div role="status" aria-label="Loading the SLA monitor" className="grid gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-64" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : (
        <>
          <section aria-label="The rules in force">
            <Card>
              <h2 className="text-h3">The rules in force</h2>
              <ul className="mt-2 grid gap-1 text-ink/80">
                {ruleSentences(data.rules, data.holidayCount).map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-ink/70">
                These are our reading of the NIC expectations. They are kept in one settings place
                so they can be changed after the insurer confirms them.
              </p>
            </Card>
          </section>

          {data.claims.length === 0 ? (
            <EmptyState
              icon="clock"
              title="No NIC deadlines are running"
              description="A deadline starts when liability is admitted on a claim, and stops when payment is recorded."
            />
          ) : (
            groupClaims(data.claims).map((group) => (
              <section key={group.key} aria-label={group.title}>
                <h2 className="ct-th mb-2">
                  {group.title} <span className="tabular">({group.claims.length})</span>
                </h2>
                <ul className="grid gap-2">
                  {group.claims.map((claim) => (
                    <li key={claim.id}>
                      <Card className="flex flex-wrap items-center gap-x-5 gap-y-3 p-3 sm:p-4">
                        <div className="min-w-0 flex-1 basis-52">
                          {canOpenClaims ? (
                            <Link
                              to={`/staff/claims/${claim.id}`}
                              className="tabular font-mono font-semibold text-brand underline-offset-2 hover:underline"
                            >
                              {claim.reference ?? 'No reference'}
                            </Link>
                          ) : (
                            <p className="tabular font-mono font-semibold">
                              {claim.reference ?? 'No reference'}
                            </p>
                          )}
                          <p className="truncate text-sm text-ink/70">
                            {claim.typeName} · {claim.assignedTo ?? 'Unassigned'}
                          </p>
                        </div>
                        <StatusPill status={claim.status} />
                        <PriorityTag priority={claim.priority} />
                        <SlaBadge clock={claim.sla} />
                      </Card>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
