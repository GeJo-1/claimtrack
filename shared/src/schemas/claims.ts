/**
 * ============================================================
 * FILE: shared/src/schemas/claims.ts
 * PURPOSE: Rules for the inputs of claim-related requests.
 * USED BY: the claims routes (server); the website later.
 * HOW IT WORKS (plain English): checks that a claim address in a URL really is a claim id
 *   shape, so garbage never reaches the database.
 * RELATED REQUIREMENT: Section 5.1 (validate all input)
 * ============================================================
 */

import { z } from 'zod';

// ------------------------------------------------------------
// SECTION 1: URL parameters
// ------------------------------------------------------------
export const claimIdParamsSchema = z.object({
  id: z.string().uuid('That claim address is not valid.'),
});
