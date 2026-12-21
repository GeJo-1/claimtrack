/**
 * ============================================================
 * FILE: shared/src/schemas/decisions.ts
 * PURPOSE: The rules for the two steps of a decision: the officer's recommendation and the
 *   supervisor's final answer.
 * USED BY: the decision routes (server) and the decision screens (to show the same limits).
 * HOW IT WORKS (plain English): 1) an officer recommends APPROVE or DECLINE and MUST write a reason
 *   2) a supervisor then answers APPROVED, DECLINED or SENT_BACK (back to assessment) and MUST write
 *   a reason, whether they agree with the officer or not 3) when a claim is DECLINED the supervisor
 *   must also write the reason the CUSTOMER will read, in plain words (the internal reason is never
 *   shown to the customer). Nothing is ever decided automatically.
 * RELATED REQUIREMENT: Section 5.3 and 7F (recommend, then supervisor confirms or overrides, with
 *   reasons; officers can never finalise a decision alone)
 * ============================================================
 */

import { z } from 'zod';

// ------------------------------------------------------------
// SECTION 1: The words and limits
// ------------------------------------------------------------
export const DECISION_RECOMMENDATIONS = ['APPROVE', 'DECLINE'] as const;
export const DECISION_RESOLUTIONS = ['APPROVED', 'DECLINED', 'SENT_BACK'] as const;

export type DecisionRecommendation = (typeof DECISION_RECOMMENDATIONS)[number];
export type DecisionResolution = (typeof DECISION_RESOLUTIONS)[number];

export const DECISION_REASON_MAX_LENGTH = 1000;
export const CUSTOMER_REASON_MAX_LENGTH = 500;

const reason = z
  .string()
  .trim()
  .min(1, 'Please write a reason.')
  .max(
    DECISION_REASON_MAX_LENGTH,
    `Please keep the reason under ${DECISION_REASON_MAX_LENGTH} characters.`,
  );

// ------------------------------------------------------------
// SECTION 2: The officer's recommendation
// ------------------------------------------------------------
export const recommendDecisionSchema = z.object({
  recommendation: z.enum(DECISION_RECOMMENDATIONS),
  reason,
});
export type RecommendDecisionInput = z.output<typeof recommendDecisionSchema>;

// ------------------------------------------------------------
// SECTION 3: The supervisor's final answer
// ------------------------------------------------------------
export const resolveDecisionSchema = z
  .object({
    resolution: z.enum(DECISION_RESOLUTIONS),
    /** The internal reason. Staff only. */
    reason,
    /** What the customer is told. Required when the claim is declined. */
    customerFacingReason: z
      .string()
      .trim()
      .max(
        CUSTOMER_REASON_MAX_LENGTH,
        `Please keep this under ${CUSTOMER_REASON_MAX_LENGTH} characters.`,
      )
      .optional(),
  })
  .refine(
    (value) =>
      value.resolution !== 'DECLINED' ||
      (value.customerFacingReason !== undefined && value.customerFacingReason.length > 0),
    {
      message: 'Please explain to the customer, in plain words, why the claim was declined.',
      path: ['customerFacingReason'],
    },
  );
export type ResolveDecisionInput = z.output<typeof resolveDecisionSchema>;
