/**
 * ============================================================
 * FILE: shared/src/schemas/informationRequests.test.ts
 * PURPOSE: Automatic checks for the rules about replying to a request for information.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas good and bad input and checks the result.
 * RELATED REQUIREMENT: Section 5.3 (information requests) and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import {
  INFO_RESPONSE_MAX_LENGTH,
  infoRequestParamsSchema,
  respondToInformationRequestSchema,
} from './informationRequests';

describe('respondToInformationRequestSchema', () => {
  it('accepts a normal reply and trims the spaces around it', () => {
    const parsed = respondToInformationRequestSchema.parse({
      response: '  The report is attached. ',
    });
    expect(parsed.response).toBe('The report is attached.');
  });

  it('treats a reply of only spaces as empty', () => {
    expect(respondToInformationRequestSchema.safeParse({ response: '    ' }).success).toBe(false);
    expect(respondToInformationRequestSchema.safeParse({ response: '' }).success).toBe(false);
  });

  it('rejects a missing reply', () => {
    expect(respondToInformationRequestSchema.safeParse({}).success).toBe(false);
  });

  it('allows exactly the limit and refuses one character more', () => {
    const atLimit = 'a'.repeat(INFO_RESPONSE_MAX_LENGTH);
    expect(respondToInformationRequestSchema.safeParse({ response: atLimit }).success).toBe(true);
    expect(respondToInformationRequestSchema.safeParse({ response: `${atLimit}a` }).success).toBe(
      false,
    );
  });
});

describe('infoRequestParamsSchema', () => {
  const id = '3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10';

  it('accepts two real ids', () => {
    expect(infoRequestParamsSchema.safeParse({ id, informationRequestId: id }).success).toBe(true);
  });

  it('rejects ids that are not ids', () => {
    expect(infoRequestParamsSchema.safeParse({ id: 'abc', informationRequestId: id }).success).toBe(
      false,
    );
    expect(infoRequestParamsSchema.safeParse({ id, informationRequestId: '1; DROP' }).success).toBe(
      false,
    );
  });
});
