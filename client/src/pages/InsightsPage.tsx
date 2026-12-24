/**
 * ============================================================
 * FILE: client/src/pages/InsightsPage.tsx
 * PURPOSE: The bottleneck view (where claims wait longest) and the review flags (claims worth a second look).
 * USED BY: client/src/AppRoutes.tsx (at /manage/insights, for supervisors and administrators).
 * HOW IT WORKS (plain English): 1) the top half walks through a claim's journey stage by stage: who
 *   holds the claim there, how many are waiting now and for how long, and how long finished stays
 *   usually took 2) the slowest stage and the longest wait are named in WORDS (a tag), not only colour
 *   3) a wait for the customer is marked as theirs, so nobody mistakes it for a team delay
 *   4) the bottom half lists flags in four groups, each with the plain reason it was raised and the rule
 *   behind it 5) every flag is a question for a person: the page says so, and nothing here changes,
 *   delays or decides a claim 6) supervisors can open a flagged claim; the administrator sees the same
 *   list without links.
 * RELATED REQUIREMENT: Section 5.5 (bottleneck view, duplicate and anomaly flags); Goal 3 (operational visibility)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS } from '@claimtrack/shared';
import { Link } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Skeleton } from '@/components/Skeleton';
import { formatDateTime } from '@/lib/format';
import type { FlagKind, InsightFlag, InsightStage, InsightsData } from '@/manage/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Words
// ------------------------------------------------------------
/** "1 day", "4 days", "9.5 days". */
const dayWord = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** What each flag group means, in plain sentences (the numbers come from the server's rules). */
function kindExplanation(kind: FlagKind, rules: InsightsData['flags']['rules']): string {
  switch (kind) {
    case 'POSSIBLE_DUPLICATE':
      return 'Two or more claims with the same policy number, or the same vehicle, on the same incident date.';
    case 'REPEAT_CLAIMANT':
      return `${rules.repeatClaims.count} or more claims from one customer within ${rules.repeatClaims.withinDays} days.`;
    case 'HIGH_AMOUNT':
      return `An estimate at least ${rules.highAmount.timesTypical} times the middle estimate for its claim type (only checked when there are ${rules.highAmount.minClaimsOfType} or more claims of that type).`;
    case 'LATE_REPORT':
      return `A claim submitted ${rules.lateReportDays} days or more after the incident.`;
  }
}

/** A small word-tag; the meaning is in the words, never in colour alone. */
function Tag({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-accent-500/15 px-2.5 py-0.5 text-sm font-semibold text-ink">
      {children}
    </span>
  );
}

// ------------------------------------------------------------
// SECTION 2: One stage of the journey
// ------------------------------------------------------------
function StageRow({
  stage,
  data,
  widest,
}: {
  stage: InsightStage;
  data: InsightsData;
  widest: number;
}) {
  const label = CLAIM_STATUS_LABELS[stage.status];
  const slowest = data.slowestStage === stage.status;
  const longest = data.longestWaitingStage === stage.status;
  const share = stage.avgStayDays !== null && widest > 0 ? (stage.avgStayDays / widest) * 100 : 0;

  return (
    <li>
      <Card className="grid gap-3 p-3 sm:p-4 md:grid-cols-[minmax(0,13rem)_1fr_minmax(0,14rem)] md:items-center">
        <div className="min-w-0">
          <h3 className="text-h3">{label}</h3>
          <p className="text-sm text-ink/70">
            Held by: {stage.holder}
            {stage.teamOwned ? '' : ' (not a team delay)'}
          </p>
          {slowest || longest ? (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {slowest ? <Tag>Slowest stage</Tag> : null}
              {longest ? <Tag>Longest wait now</Tag> : null}
            </div>
          ) : null}
        </div>

        <div>
          {stage.avgStayDays === null ? (
            <p className="text-ink/70">No finished stays yet.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-semibold">Usually takes {dayWord(stage.avgStayDays)}</p>
                <p className="text-sm text-ink/70">
                  Longest {dayWord(stage.longestStayDays ?? 0)} · {stage.completedStays}{' '}
                  {stage.completedStays === 1 ? 'stay' : 'stays'}
                </p>
              </div>
              <div
                aria-hidden="true"
                className="mt-1 h-3 overflow-hidden rounded-full bg-well shadow-[var(--shadow-sunken)]"
              >
                <div
                  className="h-full rounded-full bg-primary-500 shadow-[inset_0_1px_0_var(--lit)]"
                  style={{ width: `${Math.max(share, 2)}%` }}
                />
              </div>
              {stage.completedStays < data.minSample ? (
                <p className="mt-1 text-sm text-ink/70">
                  Only {stage.completedStays} finished, so treat this as a rough guide.
                </p>
              ) : null}
            </>
          )}
        </div>

        <div className="md:text-right">
          <p className="font-semibold">
            {stage.waitingNow === 0 ? 'Nothing waiting now' : `${stage.waitingNow} waiting now`}
          </p>
          {stage.waitingNow > 0 ? (
            <p className="text-sm text-ink/70">Longest: {dayWord(stage.longestWaitDays)}</p>
          ) : null}
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: One flag
// ------------------------------------------------------------
function FlagRow({ flag, canOpen }: { flag: InsightFlag; canOpen: boolean }) {
  return (
    <li>
      <Card className="grid gap-2 p-3 sm:p-4">
        <p className="font-medium">{flag.reason}</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {flag.claims.map((claim) => (
            <li key={claim.id} className="flex items-baseline gap-2">
              {canOpen ? (
                <Link
                  to={`/staff/claims/${claim.id}`}
                  className="tabular font-mono font-semibold text-brand underline-offset-2 hover:underline"
                >
                  {claim.reference ?? 'No reference'}
                </Link>
              ) : (
                <span className="tabular font-mono font-semibold">
                  {claim.reference ?? 'No reference'}
                </span>
              )}
              <span className="text-ink/70">{claim.typeName}</span>
            </li>
          ))}
        </ul>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 4: The page
// ------------------------------------------------------------
export default function InsightsPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useStaffData<InsightsData>('/staff/insights');
  const canOpenClaims = user?.role === 'SUPERVISOR';

  const widest = data ? Math.max(...data.stages.map((stage) => stage.avgStayDays ?? 0), 0) : 0;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Management</p>
          <h1 className="text-h1">Bottlenecks and flags</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Where claims wait longest, and which claims deserve a second look.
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
        <div role="status" aria-label="Loading the insights" className="grid gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : data === undefined ? (
        <ErrorState onRetry={reload} />
      ) : (
        <>
          <section aria-labelledby="stages" className="grid gap-3">
            <div>
              <h2 id="stages" className="text-h2">
                Where claims wait
              </h2>
              <p className="max-w-3xl text-ink/70">
                The stages of a claim in order. &quot;Usually takes&quot; averages the stays that
                have finished; &quot;waiting now&quot; counts open claims sitting there today. A
                stage is only called the slowest once {data.minSample} or more stays have finished.
              </p>
            </div>
            <ol className="grid gap-2">
              {data.stages.map((stage) => (
                <StageRow key={stage.status} stage={stage} data={data} widest={widest} />
              ))}
            </ol>
          </section>

          <section aria-labelledby="flags" className="grid gap-4">
            <div>
              <h2 id="flags" className="text-h2">
                Claims worth a second look
              </h2>
              <p className="max-w-3xl text-ink/70">
                A flag is a question for a person, not a finding. It never delays, declines or
                changes a claim, and most flagged claims turn out to be perfectly fine.
              </p>
            </div>

            {data.flags.total === 0 ? (
              <EmptyState
                icon="check"
                title="Nothing is flagged"
                description="None of the open claims break the review rules right now."
              />
            ) : (
              data.flags.byKind
                .filter((group) => group.count > 0)
                .map((group) => (
                  <section key={group.kind} aria-label={group.label} className="grid gap-2">
                    <div>
                      <h3 className="text-h3">
                        {group.label} <span className="tabular text-ink/70">({group.count})</span>
                      </h3>
                      <p className="text-sm text-ink/70">
                        {kindExplanation(group.kind, data.flags.rules)}
                      </p>
                    </div>
                    <ul className="grid gap-2">
                      {data.flags.items
                        .filter((flag) => flag.kind === group.kind)
                        .map((flag) => (
                          <FlagRow
                            key={`${flag.kind}-${flag.claims.map((claim) => claim.id).join('-')}`}
                            flag={flag}
                            canOpen={canOpenClaims}
                          />
                        ))}
                    </ul>
                  </section>
                ))
            )}
            {data.flags.items.length < data.flags.total ? (
              <p className="text-sm text-ink/70">
                Showing {data.flags.items.length} of {data.flags.total} flags.
              </p>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
