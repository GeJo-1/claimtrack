/**
 * ============================================================
 * FILE: client/src/pages/MyClaimsPage.tsx
 * PURPOSE: The customer's home: all their claims, with a button to start another.
 * USED BY: client/src/AppRoutes.tsx (at /claims).
 * HOW IT WORKS (plain English): 1) loads the customer's own claims (the server only ever
 *   returns those) 2) four filters with counts: All, In progress, Finished, Drafts 3) claims
 *   waiting for the customer's reply come first and say so in words 4) each card is one big
 *   link: a draft opens the wizard, anything else opens the claim page 5) friendly loading,
 *   error and empty states.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 5.3 (claim list); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { Link } from 'react-router';
import { isOpenStatus } from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import type { ClaimListItem } from '@/claims/types';
import { claimTypeIcon } from '@/lib/claimTypeIcon';
import { formatDate } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';

// ------------------------------------------------------------
// SECTION 1: Filters
// ------------------------------------------------------------
type Filter = 'all' | 'progress' | 'finished' | 'drafts';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'progress', label: 'In progress' },
  { key: 'finished', label: 'Finished' },
  { key: 'drafts', label: 'Drafts' },
];

function inFilter(filter: Filter, claim: ClaimListItem): boolean {
  if (filter === 'all') return true;
  if (filter === 'drafts') return claim.status === 'DRAFT';
  if (filter === 'progress') return isOpenStatus(claim.status);
  return claim.status !== 'DRAFT' && !isOpenStatus(claim.status);
}

// ------------------------------------------------------------
// SECTION 2: One claim
// ------------------------------------------------------------
function ClaimCard({ claim }: { claim: ClaimListItem }) {
  const isDraft = claim.status === 'DRAFT';
  const needsReply = claim.status === 'INFORMATION_REQUESTED';
  const to = isDraft ? `/claims/${claim.id}/edit` : `/claims/${claim.id}`;
  const when = isDraft
    ? `Started ${formatDate(claim.createdAt)}`
    : claim.submittedAt
      ? `Submitted ${formatDate(claim.submittedAt)}`
      : '';

  return (
    <li className="relative rounded-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <Card interactive className="flex flex-wrap items-center gap-4">
        <span className="ct-medal grid size-14 shrink-0 place-items-center rounded-full text-brand">
          <Icon name={claimTypeIcon(claim.claimType?.icon)} size={30} weight="duotone" accent />
        </span>
        <div className="min-w-0 flex-[1_1_12rem]">
          {/* The link's invisible overlay makes the whole card clickable. */}
          <Link
            to={to}
            className="tabular break-all font-mono text-lg font-semibold outline-none after:absolute after:inset-0"
          >
            {claim.reference ?? 'Unfinished draft'}
          </Link>
          <p className="text-ink/70">
            {claim.claimType?.name ?? 'Claim'}
            {when ? ` · ${when}` : ''}
          </p>
          {needsReply ? (
            <p className="mt-1 flex items-center gap-1.5 font-semibold">
              <Icon name="chat" size={18} weight="duotone" className="text-brand" />
              Action needed: the officer is waiting for your reply
            </p>
          ) : null}
          {isDraft ? (
            <p className="mt-1 text-sm text-ink/70">
              Saved up to step {Math.min(Math.max(claim.wizardStep, 1), 3)} of 4. Select to
              continue.
            </p>
          ) : null}
        </div>
        <StatusPill status={claim.status} />
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------

/** Draws the customer's claims page. */
export default function MyClaimsPage() {
  const { user } = useAuth();
  const claims = useApiData<{ claims: ClaimListItem[] }>('/claims');
  const [filter, setFilter] = useState<Filter>('all');

  const all = claims.data?.claims ?? [];
  const shown = all
    .filter((claim) => inFilter(filter, claim))
    // Claims waiting for the customer come first (the sort keeps the server's order otherwise).
    .sort(
      (a, b) =>
        Number(b.status === 'INFORMATION_REQUESTED') - Number(a.status === 'INFORMATION_REQUESTED'),
    );

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your claims</p>
          <h1 className="text-h1">My claims</h1>
          {user ? <p className="mt-1 text-ink/70">Welcome back, {user.firstName}.</p> : null}
        </div>
        <LinkButton to="/claims/new" size="lg" icon="arrowRight" className="w-full sm:w-auto">
          Start a claim
        </LinkButton>
      </div>

      {claims.loading ? (
        <div role="status" aria-label="Loading your claims" className="mt-6 grid gap-3">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : claims.error !== undefined || claims.data === undefined ? (
        <div className="mt-6">
          <ErrorState onRetry={claims.reload} />
        </div>
      ) : all.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon="clipboard"
            title="You have no claims yet"
            description="When you start a claim it appears here, so you can follow it from first answer to final decision."
            action={
              <LinkButton to="/claims/new" icon="arrowRight">
                Start your first claim
              </LinkButton>
            }
          />
        </div>
      ) : (
        <>
          <div role="group" aria-label="Filter claims" className="mt-6 flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <Button
                key={item.key}
                variant={filter === item.key ? 'primary' : 'secondary'}
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
              >
                {item.label} ({all.filter((claim) => inFilter(item.key, claim)).length})
              </Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="mt-6 text-ink/70">No claims in this group.</p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {shown.map((claim) => (
                <ClaimCard key={claim.id} claim={claim} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
