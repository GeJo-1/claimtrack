/**
 * ============================================================
 * FILE: client/src/pages/AssignmentBoardPage.tsx
 * PURPOSE: The supervisor's board for sharing out work: who has which open claim, and who has none.
 * USED BY: client/src/AppRoutes.tsx (at /staff/assignments, supervisors only).
 * HOW IT WORKS (plain English): 1) one column for "Unassigned" claims and one for each active
 *   officer or supervisor, with the number of open claims they hold 2) every card shows the claim,
 *   its status, priority and age, and has a "Give to" list 3) choosing a person sends the claim to
 *   them straight away (the server checks the rules, tells that person, and writes the audit log);
 *   the board then refreshes so it always shows the real situation 4) if the server refuses (for
 *   example the claim has just been finished) the reason is shown and nothing changes 5) the board
 *   loads up to 100 open claims, oldest first, and says so if there are more.
 * RELATED REQUIREMENT: Section 5.3 (supervisor assigns claims); Goal 3 (operational visibility: workload)
 * ============================================================
 */

import { useState } from 'react';
import { Link } from 'react-router';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { ageLabel, fullName } from '@/staff/format';
import { PriorityTag } from '@/staff/PriorityTag';
import type { OfficerInfo, QueueClaim, QueueResponse } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: Where the data comes from
// ------------------------------------------------------------
const OPEN_CLAIMS_PATH = '/staff/claims?scope=open&sort=submitted&order=asc&pageSize=100';
const OFFICERS_PATH = '/staff/officers';

type OfficersResponse = { officers: OfficerInfo[] };

/** One column of the board. */
type Column = {
  key: string;
  title: string;
  subtitle: string;
  claims: QueueClaim[];
};

// ------------------------------------------------------------
// SECTION 2: Working out the columns
// What it does: sorts the open claims into "Unassigned" and one column per person.
// Why: a claim held by someone who is not in the active list (for example, someone who has since
//      been deactivated) still gets a column, so no claim can disappear from the board.
// ------------------------------------------------------------
function buildColumns(claims: QueueClaim[], officers: OfficerInfo[]): Column[] {
  const columns: Column[] = [
    {
      key: 'unassigned',
      title: 'Unassigned',
      subtitle: 'Waiting to be picked up',
      claims: claims.filter((claim) => claim.assignedOfficer === null),
    },
  ];

  const known = new Set<string>();
  for (const person of officers) {
    known.add(person.id);
    columns.push({
      key: person.id,
      title: fullName(person),
      subtitle: `${person.role === 'SUPERVISOR' ? 'Supervisor' : 'Claims officer'} · ${person.openClaims} open`,
      claims: claims.filter((claim) => claim.assignedOfficer?.id === person.id),
    });
  }

  for (const claim of claims) {
    const holder = claim.assignedOfficer;
    if (!holder || known.has(holder.id)) continue;
    known.add(holder.id);
    columns.push({
      key: holder.id,
      title: fullName(holder),
      subtitle: 'Not an active officer',
      claims: claims.filter((other) => other.assignedOfficer?.id === holder.id),
    });
  }
  return columns;
}

// ------------------------------------------------------------
// SECTION 3: The "Give to" control on a card
// ------------------------------------------------------------
function AssignControl({
  claim,
  officers,
  onDone,
}: {
  claim: QueueClaim;
  officers: OfficerInfo[];
  /** Called after the attempt (success or refusal) so the board can refresh. */
  onDone: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const choices = officers.filter((person) => person.id !== claim.assignedOfficer?.id);

  async function give(officerId: string): Promise<void> {
    if (officerId === '') return;
    const person = officers.find((candidate) => candidate.id === officerId);
    setBusy(true);
    try {
      await api.post(`/staff/claims/${claim.id}/assign`, { officerId });
      toast.success(
        `${claim.reference ?? 'The claim'} now belongs to ${person ? fullName(person) : 'the chosen person'}.`,
      );
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Select
      label={claim.assignedOfficer ? 'Move to' : 'Give to'}
      value=""
      disabled={busy}
      onChange={(event) => {
        void give(event.target.value);
      }}
    >
      <option value="">Choose a person...</option>
      {choices.map((person) => (
        <option key={person.id} value={person.id}>
          {`${fullName(person)} (${person.openClaims} open)`}
        </option>
      ))}
    </Select>
  );
}

// ------------------------------------------------------------
// SECTION 4: One claim card
// ------------------------------------------------------------
function BoardCard({
  claim,
  officers,
  onDone,
}: {
  claim: QueueClaim;
  officers: OfficerInfo[];
  onDone: () => void;
}) {
  return (
    <li>
      <Card className="grid gap-3 p-3 sm:p-4">
        <div className="min-w-0">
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPill status={claim.status} />
          <PriorityTag priority={claim.priority} />
          <p className="text-sm text-ink/70">{ageLabel(claim.ageDays)}</p>
        </div>
        <AssignControl claim={claim} officers={officers} onDone={onDone} />
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 5: One column
// ------------------------------------------------------------
function BoardColumn({
  column,
  officers,
  onDone,
}: {
  column: Column;
  officers: OfficerInfo[];
  onDone: () => void;
}) {
  const headingId = `column-${column.key}`;
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col rounded-hero bg-well/70 p-3 shadow-sunken sm:p-4"
    >
      <header className="mb-3 flex items-start justify-between gap-2 px-1">
        <div className="min-w-0">
          <h2 id={headingId} className="truncate text-h3">
            {column.title}
          </h2>
          <p className="text-sm text-ink/70">{column.subtitle}</p>
        </div>
        <span
          className="tabular grid min-w-8 shrink-0 place-items-center rounded-full bg-card px-2 py-0.5 text-sm font-bold shadow-rest"
          aria-label={`${column.claims.length} shown`}
        >
          {column.claims.length}
        </span>
      </header>

      {column.claims.length === 0 ? (
        <p className="rounded-card border border-dashed border-edge/40 px-3 py-6 text-center text-ink/70">
          No open claims
        </p>
      ) : (
        <ul className="grid max-h-[70dvh] gap-3 overflow-y-auto pr-1">
          {column.claims.map((claim) => (
            <BoardCard key={claim.id} claim={claim} officers={officers} onDone={onDone} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 6: The page
// ------------------------------------------------------------
export default function AssignmentBoardPage() {
  const claimsResult = useStaffData<QueueResponse>(OPEN_CLAIMS_PATH);
  const officersResult = useStaffData<OfficersResponse>(OFFICERS_PATH);

  const claims = claimsResult.data;
  const officers = officersResult.data?.officers;
  const failed =
    (claims === undefined && claimsResult.error !== undefined) ||
    (officers === undefined && officersResult.error !== undefined);

  function reloadAll(): void {
    claimsResult.reload();
    officersResult.reload();
  }

  return (
    <div className="grid gap-6">
      <div>
        <p className="eyebrow">Supervisor</p>
        <h1 className="text-h1">Assignment board</h1>
        <p className="mt-1 max-w-2xl text-ink/70">
          See who is holding which open claim, and hand claims to the right person. The person who
          receives a claim is told, and the change is recorded in the audit log.
        </p>
      </div>

      {failed ? (
        <ErrorState onRetry={reloadAll} />
      ) : claims === undefined || officers === undefined ? (
        <div
          role="status"
          aria-label="Loading the assignment board"
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-64" />
          ))}
        </div>
      ) : claims.claims.length === 0 ? (
        <EmptyState
          icon="check"
          title="There are no open claims"
          description="New claims will appear here as customers submit them."
        />
      ) : (
        <>
          {claims.total > claims.claims.length ? (
            <p role="status" className="text-ink/70">
              Showing the {claims.claims.length} oldest of {claims.total} open claims. Hand some on
              and the next ones will appear.
            </p>
          ) : null}
          <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {buildColumns(claims.claims, officers).map((column) => (
              <BoardColumn
                key={column.key}
                column={column}
                officers={officers}
                onDone={reloadAll}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
