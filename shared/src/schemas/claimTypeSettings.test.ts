/**
 * ============================================================
 * FILE: shared/src/schemas/claimTypeSettings.test.ts
 * PURPOSE: Proves the claim type and checklist rules accept good entries, clean them up, and refuse bad ones.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas good and bad text and checks the answers: names are trimmed
 *   and must be 2 to 80 characters, an empty description becomes "nothing", "required" must be yes or no, and
 *   the order must be a non-empty list.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import {
  checklistItemSchema,
  checklistOrderSchema,
  claimTypeDetailsSchema,
  DESCRIPTION_MAX,
  NAME_MAX,
} from './claimTypeSettings';

describe('claimTypeDetailsSchema', () => {
  it('trims the name and turns an empty description into nothing', () => {
    expect(
      claimTypeDetailsSchema.parse({ name: '  Fire and property ', description: '   ' }),
    ).toEqual({
      name: 'Fire and property',
      description: null,
    });
  });

  it('keeps a real description', () => {
    expect(
      claimTypeDetailsSchema.parse({ name: 'Marine', description: ' Goods at sea. ' }),
    ).toEqual({
      name: 'Marine',
      description: 'Goods at sea.',
    });
  });

  it('refuses a missing, too short or too long name and an over-long description', () => {
    expect(claimTypeDetailsSchema.safeParse({ description: null }).success).toBe(false);
    expect(claimTypeDetailsSchema.safeParse({ name: 'A', description: null }).success).toBe(false);
    expect(
      claimTypeDetailsSchema.safeParse({ name: 'x'.repeat(NAME_MAX + 1), description: null })
        .success,
    ).toBe(false);
    expect(
      claimTypeDetailsSchema.safeParse({
        name: 'Fine',
        description: 'x'.repeat(DESCRIPTION_MAX + 1),
      }).success,
    ).toBe(false);
  });
});

describe('checklistItemSchema', () => {
  it('accepts an item and cleans it up', () => {
    expect(
      checklistItemSchema.parse({ name: ' Police report ', description: '', isRequired: true }),
    ).toEqual({ name: 'Police report', description: null, isRequired: true });
  });

  it('needs a clear yes or no for "required"', () => {
    expect(checklistItemSchema.safeParse({ name: 'Photos', description: null }).success).toBe(
      false,
    );
    expect(
      checklistItemSchema.safeParse({ name: 'Photos', description: null, isRequired: 'yes' })
        .success,
    ).toBe(false);
  });
});

describe('checklistOrderSchema', () => {
  it('needs a non-empty list of ids', () => {
    expect(checklistOrderSchema.safeParse({ ids: ['a', 'b'] }).success).toBe(true);
    expect(checklistOrderSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(checklistOrderSchema.safeParse({}).success).toBe(false);
  });
});
