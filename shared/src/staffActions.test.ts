/**
 * ============================================================
 * FILE: shared/src/staffActions.test.ts
 * PURPOSE: Automatic checks of "what may this staff member do to this claim".
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): tries the officer, the supervisor, a customer and an administrator
 *   on claims in different states and checks the answers.
 * RELATED REQUIREMENT: Section 5.3 (status control) and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { OWN_FLOW_STATUSES, staffActionsFor } from './staffActions';

const ME = 'officer-1';
const SOMEONE_ELSE = 'officer-2';

describe('staffActionsFor', () => {
  it('lets the handling officer move a submitted claim into review, and nothing else', () => {
    const actions = staffActionsFor({
      role: 'CLAIMS_OFFICER',
      userId: ME,
      status: 'SUBMITTED',
      assignedOfficerId: ME,
    });
    expect(actions.canWork).toBe(true);
    expect(actions.nextStatuses).toEqual(['UNDER_REVIEW']);
    expect(actions.canTake).toBe(false);
    expect(actions.canAddNote).toBe(true);
  });

  it('offers only ASSESSMENT from review, because "information requested" has its own screen', () => {
    const actions = staffActionsFor({
      role: 'CLAIMS_OFFICER',
      userId: ME,
      status: 'UNDER_REVIEW',
      assignedOfficerId: ME,
    });
    expect(actions.nextStatuses).toEqual(['ASSESSMENT']);
    expect(actions.canRequestInformation).toBe(true);
  });

  it('never offers decision statuses to the plain status control', () => {
    for (const status of ['UNDER_REVIEW', 'ASSESSMENT', 'DECISION_PENDING'] as const) {
      for (const role of ['CLAIMS_OFFICER', 'SUPERVISOR'] as const) {
        const { nextStatuses } = staffActionsFor({
          role,
          userId: ME,
          status,
          assignedOfficerId: ME,
        });
        expect(nextStatuses.some((next) => OWN_FLOW_STATUSES.includes(next))).toBe(false);
      }
    }
  });

  it('offers nothing while a claim waits for a decision, even to a supervisor', () => {
    const actions = staffActionsFor({
      role: 'SUPERVISOR',
      userId: 'sup-1',
      status: 'DECISION_PENDING',
      assignedOfficerId: ME,
    });
    expect(actions.nextStatuses).toEqual([]);
  });

  it('lets the handling officer recommend during assessment, but never decide', () => {
    const officer = (status: 'ASSESSMENT' | 'UNDER_REVIEW' | 'DECISION_PENDING') =>
      staffActionsFor({ role: 'CLAIMS_OFFICER', userId: ME, status, assignedOfficerId: ME });
    expect(officer('ASSESSMENT').canRecommend).toBe(true);
    expect(officer('UNDER_REVIEW').canRecommend).toBe(false);
    expect(officer('DECISION_PENDING').canRecommend).toBe(false);
    for (const status of ['ASSESSMENT', 'DECISION_PENDING'] as const)
      expect(officer(status).canResolveDecision).toBe(false);
  });

  it('lets a supervisor give the final answer only while a decision is waiting', () => {
    const supervisor = (status: 'ASSESSMENT' | 'DECISION_PENDING' | 'APPROVED') =>
      staffActionsFor({ role: 'SUPERVISOR', userId: 'sup-1', status, assignedOfficerId: ME });
    expect(supervisor('DECISION_PENDING').canResolveDecision).toBe(true);
    expect(supervisor('ASSESSMENT').canResolveDecision).toBe(false);
    expect(supervisor('APPROVED').canResolveDecision).toBe(false);
  });

  it('lets an officer withdraw an information request (back to review)', () => {
    const actions = staffActionsFor({
      role: 'CLAIMS_OFFICER',
      userId: ME,
      status: 'INFORMATION_REQUESTED',
      assignedOfficerId: ME,
    });
    expect(actions.nextStatuses).toEqual(['UNDER_REVIEW']);
    expect(actions.canRequestInformation).toBe(false);
  });

  it('walks an approved claim through settlement to closed', () => {
    const base = { role: 'CLAIMS_OFFICER', userId: ME, assignedOfficerId: ME } as const;
    expect(staffActionsFor({ ...base, status: 'APPROVED' }).nextStatuses).toEqual([
      'SETTLEMENT_RECORDED',
    ]);
    expect(staffActionsFor({ ...base, status: 'SETTLEMENT_RECORDED' }).nextStatuses).toEqual([
      'CLOSED',
    ]);
    expect(staffActionsFor({ ...base, status: 'CLOSED' }).nextStatuses).toEqual([]);
    expect(staffActionsFor({ ...base, status: 'DECLINED' }).nextStatuses).toEqual([]);
  });

  it('keeps an officer away from a claim someone else handles, or nobody handles', () => {
    for (const assignedOfficerId of [SOMEONE_ELSE, null]) {
      const actions = staffActionsFor({
        role: 'CLAIMS_OFFICER',
        userId: ME,
        status: 'UNDER_REVIEW',
        assignedOfficerId,
      });
      expect(actions.canWork).toBe(false);
      expect(actions.nextStatuses).toEqual([]);
      expect(actions.canRequestInformation).toBe(false);
      expect(actions.canAddNote).toBe(true); // notes are open to all staff
    }
  });

  it('lets a supervisor work on any claim', () => {
    const actions = staffActionsFor({
      role: 'SUPERVISOR',
      userId: 'sup-1',
      status: 'SUBMITTED',
      assignedOfficerId: SOMEONE_ELSE,
    });
    expect(actions.canWork).toBe(true);
    expect(actions.nextStatuses).toEqual(['UNDER_REVIEW']);
  });

  it('allows "take" only for open claims nobody has', () => {
    const take = (status: 'SUBMITTED' | 'CLOSED', assignedOfficerId: string | null) =>
      staffActionsFor({ role: 'CLAIMS_OFFICER', userId: ME, status, assignedOfficerId }).canTake;
    expect(take('SUBMITTED', null)).toBe(true);
    expect(take('SUBMITTED', SOMEONE_ELSE)).toBe(false);
    expect(take('CLOSED', null)).toBe(false);
  });

  it('gives customers and administrators nothing', () => {
    for (const role of ['CUSTOMER', 'ADMIN'] as const) {
      const actions = staffActionsFor({
        role,
        userId: ME,
        status: 'SUBMITTED',
        assignedOfficerId: null,
      });
      expect(actions).toEqual({
        canTake: false,
        canWork: false,
        nextStatuses: [],
        canRequestInformation: false,
        canAddNote: false,
        canRecommend: false,
        canResolveDecision: false,
      });
    }
  });
});
