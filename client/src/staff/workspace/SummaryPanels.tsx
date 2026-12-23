/**
 * ============================================================
 * FILE: client/src/staff/workspace/SummaryPanels.tsx
 * PURPOSE: The two "read-only facts" panels: the claim's details and the customer.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): laid out as labelled facts (policy number, incident date, place, estimated
 *   loss...). Dates that have not happened yet (settlement, closure) are simply left out. The
 *   customer's e-mail and phone are links so staff can reply in one click.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace)
 * ============================================================
 */

import type { ReactNode } from 'react';
import { formatDate, formatDateTime, formatGhs } from '@/lib/format';
import { fullName } from '../format';
import type { WorkspaceClaim } from '../types';
import { Panel } from './Panel';

/** One label and its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="ct-th">{label}</dt>
      <dd className="mt-0.5 wrap-break-word">{children}</dd>
    </div>
  );
}

const DASH = <span className="text-ink/60">-</span>;

export function DetailsPanel({ claim }: { claim: WorkspaceClaim }) {
  return (
    <Panel id="details" eyebrow="Claim" title="Details">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Fact label="Policy number">{claim.policyNumber ?? DASH}</Fact>
        <Fact label="Vehicle registration">{claim.vehicleRegistration ?? DASH}</Fact>
        <Fact label="Incident date">
          {claim.incidentDate ? formatDate(claim.incidentDate) : DASH}
        </Fact>
        <Fact label="Incident location">{claim.incidentLocation ?? DASH}</Fact>
        <Fact label="Estimated loss">
          {claim.estimatedLossGhs ? formatGhs(claim.estimatedLossGhs) : DASH}
        </Fact>
        <Fact label="Last status change">{formatDateTime(claim.statusChangedAt)}</Fact>
        {claim.liabilityAdmittedAt ? (
          <Fact label="Liability admitted">{formatDate(claim.liabilityAdmittedAt)}</Fact>
        ) : null}
        {claim.dischargeVoucherSignedAt ? (
          <Fact label="Discharge voucher signed">{formatDate(claim.dischargeVoucherSignedAt)}</Fact>
        ) : null}
        {claim.settlementRecordedAt ? (
          <Fact label="Settlement recorded">{formatDate(claim.settlementRecordedAt)}</Fact>
        ) : null}
        {claim.closedAt ? <Fact label="Closed">{formatDate(claim.closedAt)}</Fact> : null}
      </dl>

      <div className="mt-5 border-t border-line pt-4">
        <p className="ct-th">What the customer says happened</p>
        <p className="mt-1 wrap-break-word whitespace-pre-wrap">
          {claim.incidentDescription ?? <span className="text-ink/60">No description given.</span>}
        </p>
      </div>
    </Panel>
  );
}

export function CustomerPanel({ claim }: { claim: WorkspaceClaim }) {
  const { customer } = claim;
  return (
    <Panel id="customer" eyebrow="Policyholder" title="Customer">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
        <Fact label="Name">{fullName(customer)}</Fact>
        <Fact label="E-mail">
          <a
            href={`mailto:${customer.email}`}
            className="text-brand underline-offset-2 hover:underline"
          >
            {customer.email}
          </a>
        </Fact>
        <Fact label="Phone">
          {customer.phone ? (
            <a
              href={`tel:${customer.phone}`}
              className="text-brand underline-offset-2 hover:underline"
            >
              {customer.phone}
            </a>
          ) : (
            DASH
          )}
        </Fact>
      </dl>
    </Panel>
  );
}
