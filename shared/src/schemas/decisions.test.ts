/**
 * ============================================================
 * FILE: shared/src/schemas/decisions.test.ts
 * PURPOSE: Automatic checks for the recommendation and decision rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas good and bad input and checks the result.
 * RELATED REQUIREMENT: Section 5.3 and 7F; Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { recommendDecisionSchema, resolveDecisionSchema } from './decisions';

describe('recommendDecisionSchema', () => {
  it('needs a recommendation and a reason', () => {
    expect(
      recommendDecisionSchema.safeParse({
        recommendation: 'APPROVE',
        reason: ' Documents match. ',
      }),
    ).toMatchObject({ success: true, data: { reason: 'Documents match.' } });
    expect(
      recommendDecisionSchema.safeParse({ recommendation: 'APPROVE', reason: ' ' }).success,
    ).toBe(false);
    expect(
      recommendDecisionSchema.safeParse({ recommendation: 'MAYBE', reason: 'x' }).success,
    ).toBe(false);
    expect(recommendDecisionSchema.safeParse({ reason: 'x' }).success).toBe(false);
  });
});

describe('resolveDecisionSchema', () => {
  it('needs an internal reason for every answer', () => {
    for (const resolution of ['APPROVED', 'SENT_BACK'] as const) {
      expect(resolveDecisionSchema.safeParse({ resolution, reason: 'Fine.' }).success).toBe(true);
      expect(resolveDecisionSchema.safeParse({ resolution, reason: '' }).success).toBe(false);
    }
  });

  it('needs a customer-facing reason when declining, and only then', () => {
    const declined = { resolution: 'DECLINED', reason: 'Policy had lapsed.' };
    const missing = resolveDecisionSchema.safeParse(declined);
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.path).toEqual(['customerFacingReason']);
    expect(
      resolveDecisionSchema.safeParse({ ...declined, customerFacingReason: '  ' }).success,
    ).toBe(false);
    expect(
      resolveDecisionSchema.safeParse({
        ...declined,
        customerFacingReason: 'Your policy had expired on the date of the accident.',
      }).success,
    ).toBe(true);
  });

  it('refuses an answer that is not on the list', () => {
    expect(resolveDecisionSchema.safeParse({ resolution: 'MAYBE', reason: 'x' }).success).toBe(
      false,
    );
  });
});
