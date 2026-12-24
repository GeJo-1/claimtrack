/**
 * ============================================================
 * FILE: client/src/pages/ManagementDashboardPage.tsx
 * PURPOSE: The management dashboard: how the claims operation is doing right now.
 * USED BY: client/src/AppRoutes.tsx (at /manage, for supervisors and administrators; one shared view).
 * HOW IT WORKS (plain English): 1) asks the server for the figures, which are counted from the
 *   real claim records in one snapshot 2) six headline cards (count-up numbers) 3) charts: claims by
 *   status, by type, received per day for 30 days, the age of open claims, and the work each
 *   person holds 4) a "Needs attention" list that says WHY each claim is listed, with the written
 *   rules shown underneath 5) every figure has an honest label (for example "Average age of open
 *   claims", never "time saved") 6) supervisors get links into the queue and claims; the administrator
 *   sees the same figures without those links, because administrators do not work on claims.
 * RELATED REQUIREMENT: Section 5.5 (management dashboard); Goal 3 (operational visibility)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS, type ClaimStatus } from '@claimtrack/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon, type IconName } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { formatDateTime } from '@/lib/format';
import {
  AreaChart,
  BarList,
  ColumnChart,
  CountUp,
  type BarItem,
  type ColumnItem,
} from '@/manage/charts';
import type { DashboardData } from '@/manage/types';
import { ageLabel } from '@/staff/format';
import { PriorityTag } from '@/staff/PriorityTag';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Colours (from our tokens only)
// ------------------------------------------------------------
const STATUS_BAR: Record<ClaimStatus, string> = {
  DRAFT: 'bg-ink/30',
  SUBMITTED: 'bg-status-submitted',
  UNDER_REVIEW: 'bg-status-review',
  INFORMATION_REQUESTED: 'bg-status-info',
  ASSESSMENT: 'bg-status-assessment',
  DECISION_PENDING: 'bg-status-assessment',
  APPROVED: 'bg-status-settled',
  DECLINED: 'bg-status-declined',
  SETTLEMENT_RECORDED: 'bg-status-settled',
  CLOSED: 'bg-ink/35',
};

/** Older open claims get warmer colours, so age reads at a glance (the numbers say it too). */
const AGEING_COLORS = ['bg-primary-300', 'bg-primary-500', 'bg-accent-500', 'bg-status-risk'];

// ------------------------------------------------------------
// SECTION 2: A headline card
// ------------------------------------------------------------
function Kpi({
  icon,
  label,
  children,
  hint,
  to,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
  hint?: string;
  /** When given, the whole card opens this page. */
  to?: string | undefined;
}) {
  return (
    <li className="relative rounded-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <Card interactive={to !== undefined} className="flex items-center gap-4">
        <span className="ct-medal grid size-12 shrink-0 place-items-center rounded-full text-brand">
          <Icon name={icon} size={26} weight="duotone" accent />
        </span>
        <div className="min-w-0">
          <p className="tabular text-display leading-none font-bold">{children}</p>
          {to ? (
            <Link to={to} className="font-semibold outline-none after:absolute after:inset-0">
              {label}
            </Link>
          ) : (
            <p className="font-semibold">{label}</p>
          )}
          {hint ? <p className="text-sm text-ink/70">{hint}</p> : null}
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: A titled panel for a chart
// ------------------------------------------------------------
function ChartCard({
  id,
  title,
  note,
  className,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <Card className="h-full">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {note ? <p className="mb-4 text-sm text-ink/70">{note}</p> : <div className="mb-4" />}
        {children}
      </Card>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 4: The page
// ------------------------------------------------------------
export default function ManagementDashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useStaffData<DashboardData>('/staff/dashboard');
  // Only supervisors work on claims, so only they get links into the queue and claims.
  const canOpenClaims = user?.role === 'SUPERVISOR';
  const link = (path: string): string | undefined => (canOpenClaims ? path : undefined);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Management</p>
          <h1 className="text-h1">Dashboard</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Live figures, counted from the claim records. Unfinished drafts are never counted.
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
        <div role="status" aria-label="Loading the dashboard" className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : data.kpis.total === 0 ? (
        <EmptyState
          icon="clipboard"
          title="No claims have been submitted yet"
          description="When customers submit claims, the figures and charts appear here."
        />
      ) : (
        <>
          {/* ---- Headline figures ---- */}
          <section aria-label="Headline figures">
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon="clipboard" label="Submitted claims" hint="All time, drafts excluded">
                <CountUp value={data.kpis.total} />
              </Kpi>
              <Kpi
                icon="queue"
                label="Open claims"
                hint="Not yet finished"
                to={link('/staff/claims?scope=open')}
              >
                <CountUp value={data.kpis.open} />
              </Kpi>
              <Kpi icon="send" label="New this week" hint="Submitted in the last 7 days">
                <CountUp value={data.kpis.newThisWeek} />
              </Kpi>
              <Kpi icon="clock" label="Average age of open claims" hint="Days since submission">
                {data.kpis.avgOpenAgeDays === null ? (
                  '-'
                ) : (
                  <CountUp value={data.kpis.avgOpenAgeDays} decimals={1} />
                )}
              </Kpi>
              <Kpi
                icon="user"
                label="Unassigned open claims"
                hint="Nobody has picked them up"
                to={link('/staff/claims?assignee=unassigned&scope=open')}
              >
                <CountUp value={data.kpis.unassigned} />
              </Kpi>
              <Kpi
                icon="seal"
                label="Awaiting a decision"
                hint="Recommended, not yet answered"
                to={link('/staff/approvals')}
              >
                <CountUp value={data.kpis.awaitingDecision} />
              </Kpi>
              <Kpi icon="chat" label="Waiting on customers" hint="Information requested">
                <CountUp value={data.kpis.waitingOnCustomer} />
              </Kpi>
              <Kpi
                icon="warning"
                label="At risk of a NIC deadline"
                hint="Amber, red or overdue"
                to="/manage/sla"
              >
                <CountUp value={data.kpis.atRisk} />
              </Kpi>
            </ul>
          </section>

          {/* ---- Status and type ---- */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              id="by-status"
              title="Claims by status"
              note="Every submitted claim, by where it is now."
            >
              <BarList
                emptyText="No claims yet."
                items={data.byStatus.map((item): BarItem => ({
                  key: item.status,
                  label: CLAIM_STATUS_LABELS[item.status],
                  value: item.count,
                  color: STATUS_BAR[item.status],
                }))}
              />
            </ChartCard>
            <ChartCard
              id="by-type"
              title="Claims by type"
              note="Which kinds of claim arrive most often."
            >
              <BarList
                emptyText="No claims yet."
                items={data.byType.map((item): BarItem => ({
                  key: item.code,
                  label: item.name,
                  value: item.count,
                  color: 'bg-primary-500',
                }))}
              />
            </ChartCard>
          </div>

          {/* ---- Received over time, and the health of the NIC deadlines ---- */}
          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              id="received"
              title="Claims received"
              note={`Per day, for the last ${data.receivedByDay.length} days.`}
              className="lg:col-span-2"
            >
              <AreaChart
                points={data.receivedByDay}
                summary={`Claims received per day over the last ${data.receivedByDay.length} days: ${data.receivedByDay.reduce(
                  (total, day) => total + day.count,
                  0,
                )} in total.`}
              />
            </ChartCard>
            <ChartCard
              id="nic"
              title="NIC deadlines"
              note="Running deadlines, by how close they are."
            >
              <BarList
                emptyText="No NIC deadlines are running."
                items={[
                  {
                    key: 'green',
                    label: 'On track',
                    value: data.sla.green,
                    color: 'bg-status-settled',
                  },
                  {
                    key: 'amber',
                    label: 'Getting close',
                    value: data.sla.amber,
                    color: 'bg-accent-500',
                  },
                  { key: 'red', label: 'Urgent', value: data.sla.red, color: 'bg-status-risk' },
                  {
                    key: 'overdue',
                    label: 'Overdue',
                    value: data.sla.overdue,
                    color: 'bg-status-declined',
                  },
                ]}
              />
              <Link
                to="/manage/sla"
                className="mt-4 inline-block font-semibold text-brand underline-offset-2 hover:underline"
              >
                Open the SLA monitor
              </Link>
            </ChartCard>
          </div>

          {/* ---- Ageing and workload ---- */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              id="ageing"
              title="Age of open claims"
              note="Whole days since each open claim was submitted."
            >
              <ColumnChart
                emptyText="There are no open claims."
                items={data.ageing.map((item, index): ColumnItem => ({
                  key: item.key,
                  label: item.label,
                  value: item.count,
                  color: AGEING_COLORS[index] ?? 'bg-primary-500',
                }))}
              />
            </ChartCard>
            <ChartCard
              id="workload"
              title="Open claims per person"
              note="Who is holding the work, and how much is waiting for someone."
            >
              <BarList
                emptyText="No open claims."
                items={[
                  ...data.workload.people.map((person): BarItem => ({
                    key: person.id,
                    label: person.name,
                    value: person.openClaims,
                    color: 'bg-primary-500',
                  })),
                  {
                    key: 'unassigned',
                    label: 'Unassigned',
                    value: data.workload.unassigned,
                    color: 'bg-accent-500',
                  },
                ]}
              />
            </ChartCard>
          </div>

          {/* ---- Needs attention ---- */}
          <section aria-labelledby="attention">
            <Card>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 id="attention" className="text-h3">
                    Needs attention
                  </h2>
                  <p className="text-sm text-ink/70">
                    {data.attention.total === 0
                      ? 'Nothing is breaking the rules below.'
                      : data.attention.total > data.attention.claims.length
                        ? `Showing ${data.attention.claims.length} of ${data.attention.total} claims, oldest first.`
                        : `${data.attention.total} ${data.attention.total === 1 ? 'claim' : 'claims'}, oldest first.`}
                  </p>
                </div>
              </div>

              {data.attention.claims.length > 0 ? (
                <ul className="mt-4 grid gap-2">
                  {data.attention.claims.map((claim) => (
                    <li
                      key={claim.id}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-well/50 px-3 py-2.5"
                    >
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
                          {claim.typeName} · {claim.assignedTo ?? 'Unassigned'} ·{' '}
                          {ageLabel(claim.ageDays)} old
                        </p>
                      </div>
                      <StatusPill status={claim.status} />
                      <PriorityTag priority={claim.priority} />
                      <ul className="flex basis-full flex-wrap gap-2">
                        {claim.reasons.map((reason) => (
                          <li
                            key={reason}
                            className="inline-flex items-center gap-1.5 rounded-full bg-accent-500/15 px-2.5 py-0.5 text-sm font-semibold"
                          >
                            <Icon name="warning" size={16} weight="duotone" />
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              ) : null}

              <p className="mt-4 text-sm text-ink/70">
                A claim is listed when it is open and: nobody has it for{' '}
                {data.attention.rules.unassignedDays} days or more; or it has not moved for{' '}
                {data.attention.rules.stalledDays} days or more (waiting for the customer does not
                count); or it is high priority and {data.attention.rules.highPriorityDays} days old
                or more; or a NIC deadline is amber, red or overdue.
              </p>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
