/**
 * ============================================================
 * FILE: shared/src/schemas/audit.test.ts
 * PURPOSE: Automatic checks for the audit filter rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schema typical URL text and bad input, and checks
 *   the result.
 * RELATED REQUIREMENT: Section 5.4 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { auditQuerySchema } from './audit';

describe('auditQuerySchema', () => {
  it('fills in the defaults when nothing is given', () => {
    const query = auditQuerySchema.parse({});
    expect(query.limit).toBe(50);
    expect(query.action).toBeUndefined();
  });

  it('turns URL text into numbers and dates', () => {
    const query = auditQuerySchema.parse({ limit: '5', cursor: '120', from: '2026-11-01' });
    expect(query.limit).toBe(5);
    expect(query.cursor).toBe(120);
    expect(query.from).toBeInstanceOf(Date);
  });

  it('rejects an action that does not exist', () => {
    expect(auditQuerySchema.safeParse({ action: 'DELETE_EVERYTHING' }).success).toBe(false);
  });

  it('rejects a page size above 100', () => {
    expect(auditQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
  });

  it('rejects a date that is not a date', () => {
    expect(auditQuerySchema.safeParse({ from: 'yesterday' }).success).toBe(false);
  });
});
