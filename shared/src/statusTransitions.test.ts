/**
 * ============================================================
 * FILE: shared/src/statusTransitions.test.ts
 * PURPOSE: Automated tests proving the claim state machine behaves as designed.
 * USED BY: "npm test" (Vitest).
 * HOW IT WORKS (plain English): each test states one rule, such as "an officer
 *   cannot approve a claim", and checks the code agrees. If anyone later edits
 *   the table wrongly, a test fails straight away.
 * RELATED REQUIREMENT: Section 11: invalid-transition rules and role permissions are tested
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { CLAIM_STATUSES } from './claimStatus';
import { ROLES } from './roles';
import { TRANSITIONS, allowedNextStatuses, canTransition } from './statusTransitions';

// ------------------------------------------------------------
// SECTION 1: Valid and invalid moves
// ------------------------------------------------------------
describe('claim status transitions', () => {
  it('lets an officer start reviewing a submitted claim', () => {
    expect(canTransition('SUBMITTED', 'UNDER_REVIEW', 'CLAIMS_OFFICER')).toBe(true);
  });

  it('rejects jumping from SUBMITTED straight to SETTLEMENT_RECORDED', () => {
    for (const role of ROLES) {
      expect(canTransition('SUBMITTED', 'SETTLEMENT_RECORDED', role)).toBe(false);
    }
  });

  it('does not let an officer approve or decline a claim alone', () => {
    expect(canTransition('DECISION_PENDING', 'APPROVED', 'CLAIMS_OFFICER')).toBe(false);
    expect(canTransition('DECISION_PENDING', 'DECLINED', 'CLAIMS_OFFICER')).toBe(false);
    expect(canTransition('ASSESSMENT', 'APPROVED', 'CLAIMS_OFFICER')).toBe(false);
  });

  it('lets a supervisor confirm or decline a pending decision', () => {
    expect(canTransition('DECISION_PENDING', 'APPROVED', 'SUPERVISOR')).toBe(true);
    expect(canTransition('DECISION_PENDING', 'DECLINED', 'SUPERVISOR')).toBe(true);
  });

  it('only allows APPROVED to be reached from DECISION_PENDING', () => {
    const sources = CLAIM_STATUSES.filter((from) =>
      TRANSITIONS[from].some((move) => move.to === 'APPROVED'),
    );
    expect(sources).toEqual(['DECISION_PENDING']);
  });
});

// ------------------------------------------------------------
// SECTION 2: Roles
// ------------------------------------------------------------
describe('who may move claims', () => {
  it('gives administrators no claim transitions at all', () => {
    for (const status of CLAIM_STATUSES) {
      expect(allowedNextStatuses(status, 'ADMIN')).toEqual([]);
    }
  });

  it('only lets a customer submit a draft or reply to an information request', () => {
    const customerMoves = CLAIM_STATUSES.flatMap((from) =>
      allowedNextStatuses(from, 'CUSTOMER').map((to) => `${from}->${to}`),
    );
    expect(customerMoves.sort()).toEqual([
      'DRAFT->SUBMITTED',
      'INFORMATION_REQUESTED->UNDER_REVIEW',
    ]);
  });

  it('gives a supervisor every move an officer has', () => {
    for (const status of CLAIM_STATUSES) {
      for (const next of allowedNextStatuses(status, 'CLAIMS_OFFICER')) {
        expect(canTransition(status, next, 'SUPERVISOR')).toBe(true);
      }
    }
  });
});

// ------------------------------------------------------------
// SECTION 3: Table integrity
// ------------------------------------------------------------
describe('transition table integrity', () => {
  it('has an entry for every status and only points at real statuses', () => {
    for (const status of CLAIM_STATUSES) {
      expect(TRANSITIONS[status]).toBeDefined();
      for (const move of TRANSITIONS[status]) {
        expect(CLAIM_STATUSES).toContain(move.to);
      }
    }
  });

  it('treats DECLINED and CLOSED as final', () => {
    expect(TRANSITIONS.DECLINED).toEqual([]);
    expect(TRANSITIONS.CLOSED).toEqual([]);
  });
});
