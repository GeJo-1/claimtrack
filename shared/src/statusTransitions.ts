/**
 * ============================================================
 * FILE: shared/src/statusTransitions.ts
 * PURPOSE: The claim state machine: which status can follow which, and who may make each move.
 * USED BY: the API (rejects illegal moves) and the staff screen (shows only valid choices).
 * HOW IT WORKS (plain English): 1) TRANSITIONS is a table: for each status, the
 *   statuses it may move to and the roles allowed to do it 2) allowedNextStatuses
 *   answers "what can this person do next?" 3) canTransition answers yes/no.
 *   The server ALWAYS checks this table; the screen only uses it to hide invalid buttons.
 * RELATED REQUIREMENT: Section 5.3: enforce a status state machine on the server;
 *   Section 7F: officers can never finalise a decision alone
 * ============================================================
 */

import type { ClaimStatus } from './claimStatus';
import type { Role } from './roles';

// ------------------------------------------------------------
// SECTION 1: Who may do what
// What it does: named groups of roles so the table below reads clearly.
// Why: supervisors can do everything officers can; admins process no claims at all.
// ------------------------------------------------------------
const STAFF: readonly Role[] = ['CLAIMS_OFFICER', 'SUPERVISOR'];
const SUPERVISOR_ONLY: readonly Role[] = ['SUPERVISOR'];
const CUSTOMER_ONLY: readonly Role[] = ['CUSTOMER'];
const CUSTOMER_OR_STAFF: readonly Role[] = ['CUSTOMER', 'CLAIMS_OFFICER', 'SUPERVISOR'];

interface Transition {
  to: ClaimStatus;
  roles: readonly Role[];
}

// ------------------------------------------------------------
// SECTION 2: The table of legal moves
// What it does: from each status, the only moves allowed.
// Why: there is no way from SUBMITTED straight to SETTLEMENT_RECORDED, and only
//      a supervisor can reach APPROVED or DECLINED (via DECISION_PENDING).
//      Customers only trigger their own two moves: submitting, and replying
//      to an information request (through dedicated actions, never a free "set status").
// ------------------------------------------------------------
export const TRANSITIONS: Record<ClaimStatus, readonly Transition[]> = {
  DRAFT: [{ to: 'SUBMITTED', roles: CUSTOMER_ONLY }],
  SUBMITTED: [{ to: 'UNDER_REVIEW', roles: STAFF }],
  UNDER_REVIEW: [
    { to: 'INFORMATION_REQUESTED', roles: STAFF },
    { to: 'ASSESSMENT', roles: STAFF },
  ],
  INFORMATION_REQUESTED: [{ to: 'UNDER_REVIEW', roles: CUSTOMER_OR_STAFF }],
  ASSESSMENT: [
    { to: 'INFORMATION_REQUESTED', roles: STAFF },
    { to: 'DECISION_PENDING', roles: STAFF },
  ],
  DECISION_PENDING: [
    { to: 'APPROVED', roles: SUPERVISOR_ONLY },
    { to: 'DECLINED', roles: SUPERVISOR_ONLY },
    { to: 'ASSESSMENT', roles: SUPERVISOR_ONLY },
  ],
  APPROVED: [{ to: 'SETTLEMENT_RECORDED', roles: STAFF }],
  DECLINED: [],
  SETTLEMENT_RECORDED: [{ to: 'CLOSED', roles: STAFF }],
  CLOSED: [],
};

// ------------------------------------------------------------
// SECTION 3: Questions the rest of the app can ask
// ------------------------------------------------------------

/** Returns the statuses this role may move a claim to from the given status. */
export function allowedNextStatuses(from: ClaimStatus, role: Role): ClaimStatus[] {
  return TRANSITIONS[from].filter((move) => move.roles.includes(role)).map((move) => move.to);
}

/** Returns true only if this role may move a claim from "from" to "to". */
export function canTransition(from: ClaimStatus, to: ClaimStatus, role: Role): boolean {
  return allowedNextStatuses(from, role).includes(to);
}
