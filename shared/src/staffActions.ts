/**
 * ============================================================
 * FILE: shared/src/staffActions.ts
 * PURPOSE: Answers "what may THIS staff member do to THIS claim right now?" in one place.
 * USED BY: the server (to refuse anything not on the list) and the claim workspace screen (to
 *   show only the buttons that will work).
 * HOW IT WORKS (plain English): 1) an officer may work on a claim only if they are the officer
 *   handling it; a supervisor may work on any claim 2) the status control offers only the legal
 *   next statuses (from the state machine) EXCEPT the ones that have their own proper screen:
 *   "Information requested" (the officer must say what is needed), "Decision pending", "Approved"
 *   and "Declined" (a decision needs a recommendation and a reason); a claim waiting for a
 *   decision offers nothing here at all 3) taking a claim is possible
 *   only when it is open and nobody has it yet 4) adding an internal note is open to every
 *   staff member 5) recommending a decision is possible during assessment, and only a supervisor
 *   can give the final answer. The server ALWAYS repeats these checks; the screen only uses this to hide buttons.
 * RELATED REQUIREMENT: Section 5.3 (status control shows valid next states only); Section 7F
 *   (officers can never finalise a decision alone)
 * ============================================================
 */

import { isOpenStatus, type ClaimStatus } from './claimStatus';
import { can } from './permissions';
import type { Role } from './roles';
import { allowedNextStatuses, canTransition } from './statusTransitions';

// ------------------------------------------------------------
// SECTION 1: Moves that have their own flow
// ------------------------------------------------------------
/** Statuses that are never set with the plain status control. */
export const OWN_FLOW_STATUSES: readonly ClaimStatus[] = [
  'INFORMATION_REQUESTED',
  'DECISION_PENDING',
  'APPROVED',
  'DECLINED',
];

// ------------------------------------------------------------
// SECTION 2: The answer
// ------------------------------------------------------------
export type StaffActionInput = {
  role: Role;
  userId: string;
  status: ClaimStatus;
  /** The id of the officer handling the claim, or null if nobody has it yet. */
  assignedOfficerId: string | null;
};

export type StaffActions = {
  /** An officer may take this claim (it is open and nobody has it). */
  canTake: boolean;
  /** This person may change the claim: they handle it, or they are a supervisor. */
  canWork: boolean;
  /** The statuses the plain status control may offer. */
  nextStatuses: ClaimStatus[];
  canRequestInformation: boolean;
  canAddNote: boolean;
  /** An officer may recommend a decision (the claim is in assessment). */
  canRecommend: boolean;
  /** A supervisor may give the final answer (the claim waits for a decision). */
  canResolveDecision: boolean;
};

/** Takes the person's role and id and the claim's status and handler; returns what they may do. */
export function staffActionsFor(input: StaffActionInput): StaffActions {
  const { role, userId, status, assignedOfficerId } = input;

  const isHandler = role === 'SUPERVISOR' || assignedOfficerId === userId;
  const canWork = can(role, 'claim:advance') && isHandler;

  // A claim waiting for a supervisor's decision is handled by the decision flow only (Part 5.3),
  // including sending it back, which needs a written reason.
  const nextStatuses =
    canWork && status !== 'DECISION_PENDING'
      ? allowedNextStatuses(status, role).filter(
          (next) =>
            !OWN_FLOW_STATUSES.includes(next) &&
            // a settlement needs its own permission
            (next !== 'SETTLEMENT_RECORDED' || can(role, 'settlement:record')),
        )
      : [];

  return {
    canTake: can(role, 'claim:take') && isOpenStatus(status) && assignedOfficerId === null,
    canWork,
    nextStatuses,
    canRequestInformation:
      canWork && can(role, 'info:request') && canTransition(status, 'INFORMATION_REQUESTED', role),
    canAddNote: can(role, 'note:add'),
    canRecommend:
      canWork && can(role, 'decision:recommend') && canTransition(status, 'DECISION_PENDING', role),
    // Only a supervisor can give the final answer, and officers can never do it alone.
    canResolveDecision: can(role, 'decision:resolve') && status === 'DECISION_PENDING',
  };
}
