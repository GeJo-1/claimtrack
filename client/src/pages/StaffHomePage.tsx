/**
 * ============================================================
 * FILE: client/src/pages/StaffHomePage.tsx
 * PURPOSE: The staff work dashboard: what needs attention right now, in one calm screen.
 * USED BY: client/src/AppRoutes.tsx (at /staff, the home of officers and supervisors).
 * HOW IT WORKS (plain English): 1) four tiles with live counts: claims waiting to be picked up,
 *   my open claims, claims waiting for a customer's reply, claims waiting for a supervisor's
 *   decision; each tile opens the queue already filtered 2) below, two short lists: my open
 *   claims and unassigned claims, both oldest first, so the claim that has waited longest is
 *   on top 3) unassigned claims have a "Take" button 4) charts, deadline risk and team figures
 *   belong to the supervisor dashboard (Stage 6), not here.
 * RELATED REQUIREMENT: Section 5.3 (staff work dashboard); Goal 3 (operational visibility)
 * ============================================================
 */

import { Link } from 'react-router';
import { ROLE_LABELS } from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon, type IconName } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { ageLabel, fullName } from '@/staff/format';
import { PriorityTag } from '@/staff/PriorityTag';
import { TakeButton } from '@/staff/TakeButton';
import type { QueueClaim, QueueResponse } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Where the lists and tiles come from
// ------------------------------------------------------------
const MINE_PATH = '/staff/claims?assignee=me&scope=open&sort=submitted&order=asc&pageSize=5';
const UNASSIGNED_PATH =
  '/staff/claims?assignee=unassigned&scope=open&sort=submitted&order=asc&pageSize=5';

// ------------------------------------------------------------
// SECTION 2: One tile
// ------------------------------------------------------------
function Tile({
  icon,
  label,
  value,
  to,
}: {
  icon: IconName;
  label: string;
  value: number | undefined;
  to: string;
}) {
  return (
    <li className="relative rounded-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <Card interactive className="flex items-center gap-4">
        <span className="ct-medal grid size-12 shrink-0 place-items-center rounded-full text-brand">
          <Icon name={icon} size={26} weight="duotone" accent />
        </span>
        <div className="min-w-0">
          <p className="tabular text-display leading-none font-bold">{value ?? '-'}</p>
          <Link to={to} className="font-semibold outline-none after:absolute after:inset-0">
            {label}
          </Link>
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: A short list of claims
// ------------------------------------------------------------
type ListResult = { data: QueueResponse | undefined; loading: boolean; reload: () => void };

function ClaimList({
  id,
  title,
  description,
  seeAll,
  result,
  emptyTitle,
  emptyDescription,
  withTake,
  onChanged,
}: {
  /** A short name used to link the heading to its section. */
  id: string;
  title: string;
  description: string;
  seeAll: string;
  result: ListResult;
  emptyTitle: string;
  emptyDescription: string;
  withTake: boolean;
  /** Called after a claim is taken, so the whole page refreshes. */
  onChanged: () => void;
}) {
  const claims: QueueClaim[] = result.data?.claims ?? [];

  return (
    <section aria-labelledby={`${id}-title`} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={`${id}-title`} className="text-h3">
            {title}
          </h2>
          <p className="text-ink/70">{description}</p>
        </div>
        <Link to={seeAll} className="font-semibold text-brand underline-offset-2 hover:underline">
          See all
        </Link>
      </div>

      <div className="mt-4">
        {result.data === undefined && result.loading ? (
          <div role="status" aria-label={`Loading ${title}`} className="grid gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        ) : result.data === undefined ? (
          <ErrorState onRetry={result.reload} />
        ) : claims.length === 0 ? (
          <EmptyState icon="check" title={emptyTitle} description={emptyDescription} />
        ) : (
          <ul className="grid gap-2">
            {claims.map((claim) => (
              <li key={claim.id}>
                <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
                  <div className="min-w-0 flex-1 basis-48">
                    <Link
                      to={`/staff/claims/${claim.id}`}
                      className="tabular font-mono font-semibold text-brand underline-offset-2 hover:underline"
                    >
                      {claim.reference ?? 'No reference'}
                    </Link>
                    <p className="truncate text-sm text-ink/70">
                      {fullName(claim.customer)} · {claim.claimType.name}
                    </p>
                  </div>
                  <StatusPill status={claim.status} />
                  <PriorityTag priority={claim.priority} />
                  <p className="text-sm text-ink/70">{ageLabel(claim.ageDays)}</p>
                  {withTake ? (
                    <TakeButton claimId={claim.id} reference={claim.reference} onDone={onChanged} />
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 4: The page
// ------------------------------------------------------------

/** Draws the staff work dashboard. */
export default function StaffHomePage() {
  const { user } = useAuth();
  const mine = useStaffData<QueueResponse>(MINE_PATH);
  const unassigned = useStaffData<QueueResponse>(UNASSIGNED_PATH);

  // Either answer carries the same counts; use whichever arrived.
  const totals = (mine.data ?? unassigned.data)?.totals;

  // "Taking" a claim changes both lists and the tiles, so refresh them together.
  const refreshBoth = () => {
    mine.reload();
    unassigned.reload();
  };

  return (
    <section>
      <p className="eyebrow">Staff workspace</p>
      <h1 className="text-h1">Dashboard</h1>
      {user ? (
        <p className="mt-1 text-ink/70">
          Welcome back, {user.firstName}. You are signed in as {ROLE_LABELS[user.role]}.
        </p>
      ) : null}

      <ul aria-label="Today at a glance" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          icon="clipboard"
          label="Waiting to be picked up"
          value={totals?.unassigned}
          to="/staff/claims?assignee=unassigned&scope=open"
        />
        <Tile
          icon="user"
          label="My open claims"
          value={totals?.mine}
          to="/staff/claims?assignee=me&scope=open"
        />
        <Tile
          icon="chat"
          label="Waiting for a customer"
          value={totals?.byStatus.INFORMATION_REQUESTED ?? (totals ? 0 : undefined)}
          to="/staff/claims?status=INFORMATION_REQUESTED"
        />
        <Tile
          icon="seal"
          label="Waiting for a decision"
          value={totals?.byStatus.DECISION_PENDING ?? (totals ? 0 : undefined)}
          to="/staff/claims?status=DECISION_PENDING"
        />
      </ul>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <ClaimList
          id="my-claims"
          title="My open claims"
          description="Oldest first, so the longest wait is on top."
          seeAll="/staff/claims?assignee=me&scope=open&sort=submitted&order=asc"
          result={mine}
          emptyTitle="Nothing is assigned to you"
          emptyDescription="Take a claim from the list of unassigned claims to start working on it."
          withTake={false}
          onChanged={refreshBoth}
        />
        <ClaimList
          id="unassigned-claims"
          title="Unassigned claims"
          description="Waiting for someone to pick them up."
          seeAll="/staff/claims?assignee=unassigned&scope=open&sort=submitted&order=asc"
          result={unassigned}
          emptyTitle="Everything is picked up"
          emptyDescription="There are no unassigned claims right now."
          withTake
          onChanged={refreshBoth}
        />
      </div>

      <div className="mt-8">
        <LinkButton to="/staff/claims" variant="secondary" icon="queue">
          Open the full claims queue
        </LinkButton>
      </div>
    </section>
  );
}
