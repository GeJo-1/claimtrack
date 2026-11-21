/**
 * ============================================================
 * FILE: client/src/claims/statusJourney.ts
 * PURPOSE: Turns a claim's status into the customer's view: five stages, and plain-English text.
 * USED BY: the tracker (ClaimTracker) and the claim page.
 * HOW IT WORKS (plain English): the ten internal statuses become five stages a customer
 *   understands: Submitted, Under review, Assessment, Decision, Settlement. For each stage we
 *   work out whether it is done, current, paused (waiting for the customer), declined, not
 *   reached yet, or not needed. A closed claim is read from its HISTORY (did it pass through
 *   "settlement recorded" or "declined"?) instead of being guessed. Each status also has a
 *   plain sentence for "what is happening now" and "what happens next". No time frames are
 *   promised, because the system does not know them.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 5.2 (status tracking)
 * ============================================================
 */

import type { ClaimStatus } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: The five stages
// ------------------------------------------------------------
export const STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'review', label: 'Under review' },
  { key: 'assessment', label: 'Assessment' },
  { key: 'decision', label: 'Decision' },
  { key: 'settlement', label: 'Settlement' },
] as const;

export type StageState = 'done' | 'current' | 'paused' | 'declined' | 'upcoming' | 'skipped';

/** Which stage each still-open status sits at (0 = Submitted ... 4 = Settlement). */
const STAGE_OF_STATUS: Partial<Record<ClaimStatus, number>> = {
  SUBMITTED: 0,
  UNDER_REVIEW: 1,
  INFORMATION_REQUESTED: 1,
  ASSESSMENT: 2,
  DECISION_PENDING: 3,
  APPROVED: 4, // the decision is made; the claim now waits for its settlement
};

// ------------------------------------------------------------
// SECTION 2: The state of each stage
// ------------------------------------------------------------

/**
 * Takes the claim's status and (optionally) every status it has been through;
 * returns the state of the five stages, in order.
 */
export function stageStates(
  status: ClaimStatus,
  visited: readonly ClaimStatus[] = [],
): StageState[] {
  const everyStage = (state: StageState): StageState[] => STAGES.map(() => state);

  if (status === 'DRAFT') return everyStage('upcoming');

  const settled =
    status === 'SETTLEMENT_RECORDED' ||
    (status === 'CLOSED' && visited.includes('SETTLEMENT_RECORDED'));
  const declined =
    status === 'DECLINED' ||
    (status === 'CLOSED' &&
      visited.includes('DECLINED') &&
      !visited.includes('SETTLEMENT_RECORDED'));

  if (declined) return ['done', 'done', 'done', 'declined', 'skipped'];
  if (settled || status === 'CLOSED') return everyStage('done');

  const index = STAGE_OF_STATUS[status] ?? 0;
  return STAGES.map((_, position) => {
    if (position < index) return 'done';
    if (position > index) return 'upcoming';
    return status === 'INFORMATION_REQUESTED' ? 'paused' : 'current';
  });
}

// ------------------------------------------------------------
// SECTION 3: Plain-English explanations
// ------------------------------------------------------------
export const STATUS_EXPLAINER: Record<ClaimStatus, { now: string; next: string }> = {
  DRAFT: {
    now: 'You have not submitted this claim yet.',
    next: 'Finish the steps and submit it.',
  },
  SUBMITTED: {
    now: 'We have your claim. It is waiting for a claims officer.',
    next: 'An officer will be assigned and start reviewing it.',
  },
  UNDER_REVIEW: {
    now: 'A claims officer is reviewing your claim.',
    next: 'They may ask you for more information, or move on to assessing the loss.',
  },
  INFORMATION_REQUESTED: {
    now: 'The officer needs something more from you before the review can continue.',
    next: 'Once you reply, your claim goes back to review.',
  },
  ASSESSMENT: {
    now: 'Your loss is being assessed.',
    next: 'The officer will prepare a recommendation for a supervisor.',
  },
  DECISION_PENDING: {
    now: 'A recommendation is with a supervisor.',
    next: 'A person confirms the decision. Nothing is decided automatically.',
  },
  APPROVED: {
    now: 'Your claim has been approved.',
    next: 'The settlement will be recorded.',
  },
  DECLINED: {
    now: 'Your claim has been declined.',
    next: 'You can contact your insurer if you have questions about this decision.',
  },
  SETTLEMENT_RECORDED: {
    now: 'The settlement has been recorded.',
    next: 'Your claim will be closed.',
  },
  CLOSED: {
    now: 'This claim is closed.',
    next: 'No further action is needed.',
  },
};
