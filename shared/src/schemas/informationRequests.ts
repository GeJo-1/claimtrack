/**
 * ============================================================
 * FILE: shared/src/schemas/informationRequests.ts
 * PURPOSE: The rules for a customer's reply to an officer's request for more information.
 * USED BY: the reply route (server) and the reply box on the claim page (website, for the limit).
 * HOW IT WORKS (plain English): 1) the web address must name a real claim and a real request
 *   2) the reply must contain some text (spaces at the ends are trimmed away, so a reply of only
 *   spaces counts as empty) 3) the reply may be at most 2000 characters, the same as the
 *   "what happened" answer, so one box feels like the other.
 * RELATED REQUIREMENT: Section 5.3 (information requests); Section 5.1 (validate every input)
 * ============================================================
 */

import { z } from 'zod';

// ------------------------------------------------------------
// SECTION 1: Limits
// ------------------------------------------------------------
/** The most characters a reply may hold. */
export const INFO_RESPONSE_MAX_LENGTH = 2000;

// ------------------------------------------------------------
// SECTION 2: The web address and the reply
// ------------------------------------------------------------
/** The :id (claim) and :informationRequestId parts of the reply address. */
export const infoRequestParamsSchema = z.object({
  id: z.string().uuid('That claim reference is not valid.'),
  informationRequestId: z.string().uuid('That request reference is not valid.'),
});

/** The body of a reply. */
export const respondToInformationRequestSchema = z.object({
  response: z
    .string()
    .trim()
    .min(1, 'Please write your reply.')
    .max(
      INFO_RESPONSE_MAX_LENGTH,
      `Your reply must be at most ${INFO_RESPONSE_MAX_LENGTH} characters.`,
    ),
});
export type RespondToInformationRequestInput = z.output<typeof respondToInformationRequestSchema>;
