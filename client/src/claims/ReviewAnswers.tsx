/**
 * ============================================================
 * FILE: client/src/claims/ReviewAnswers.tsx
 * PURPOSE: A read-only summary of the answers, with a "Change" button for each part.
 * USED BY: client/src/claims/StepReview.tsx
 * HOW IT WORKS (plain English): two cards, one per wizard step that holds answers. Each lists
 *   question and answer pairs, and its Change button jumps back to that step. Anything not
 *   answered shows "Not answered yet" so gaps are obvious. Dates and money are written the way
 *   people read them.
 * RELATED REQUIREMENT: Section 5.3 (review before submit); Goal 2 (clear, accessible summary)
 * ============================================================
 */

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { formatDate, formatGhs } from '@/lib/format';
import type { DraftClaim } from './types';

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-3 sm:gap-4">
      <dt className="font-semibold text-ink/70">{label}</dt>
      <dd className="whitespace-pre-wrap wrap-break-word sm:col-span-2">
        {value || 'Not answered yet'}
      </dd>
    </div>
  );
}

interface ReviewAnswersProps {
  claim: DraftClaim;
  /** Called with the step to open when a Change button is pressed. */
  onChange: (step: number) => void;
}

/** Draws the two summary cards. */
export function ReviewAnswers({ claim, onChange }: ReviewAnswersProps) {
  return (
    <div className="grid gap-4">
      <Card padded={false} className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-h3">When and where</h3>
          <Button variant="ghost" aria-label="Change when and where" onClick={() => onChange(2)}>
            Change
          </Button>
        </div>
        <dl className="grid gap-3">
          <Row label="Claim type" value={claim.claimType.name} />
          <Row label="Policy number" value={claim.policyNumber ?? ''} />
          <Row
            label="Date of the incident"
            value={claim.incidentDate ? formatDate(claim.incidentDate) : ''}
          />
          <Row label="Where it happened" value={claim.incidentLocation ?? ''} />
        </dl>
      </Card>

      <Card padded={false} className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-h3">What happened</h3>
          <Button variant="ghost" aria-label="Change what happened" onClick={() => onChange(3)}>
            Change
          </Button>
        </div>
        <dl className="grid gap-3">
          {claim.vehicleRegistration ? (
            <Row label="Vehicle" value={claim.vehicleRegistration} />
          ) : null}
          <Row label="Description" value={claim.incidentDescription ?? ''} />
          <Row
            label="Estimated loss"
            value={claim.estimatedLossGhs ? formatGhs(claim.estimatedLossGhs) : ''}
          />
        </dl>
      </Card>
    </div>
  );
}
