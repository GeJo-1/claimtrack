/**
 * ============================================================
 * FILE: client/src/claims/statusJourney.test.ts
 * PURPOSE: Proves the tracker tells the truth for every kind of claim, including the awkward ones.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): feeds statuses (and histories) to the stage logic and checks the
 *   five stage states that come back.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { stageStates } from './statusJourney';

describe('stageStates', () => {
  it('marks earlier stages done and the current one current', () => {
    expect(stageStates('ASSESSMENT')).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
  });

  it('shows a pause while the customer owes information', () => {
    expect(stageStates('INFORMATION_REQUESTED')).toEqual([
      'done',
      'paused',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
  });

  it('shows an approved claim waiting for its settlement', () => {
    expect(stageStates('APPROVED')).toEqual(['done', 'done', 'done', 'done', 'current']);
  });

  it('shows a declined claim with no settlement stage', () => {
    expect(stageStates('DECLINED')).toEqual(['done', 'done', 'done', 'declined', 'skipped']);
  });

  it('completes every stage once a settlement is recorded', () => {
    expect(stageStates('SETTLEMENT_RECORDED')).toEqual(['done', 'done', 'done', 'done', 'done']);
  });

  it('reads a closed claim from its history', () => {
    expect(stageStates('CLOSED', ['DECLINED'])).toEqual([
      'done',
      'done',
      'done',
      'declined',
      'skipped',
    ]);
    expect(stageStates('CLOSED', ['SETTLEMENT_RECORDED'])).toEqual([
      'done',
      'done',
      'done',
      'done',
      'done',
    ]);
  });

  it('treats a draft as not started', () => {
    expect(stageStates('DRAFT')).toEqual([
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
  });
});
