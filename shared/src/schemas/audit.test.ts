/**
 * ============================================================
 * FILE: shared/src/schemas/audit.test.ts
 * PURPOSE: Automatic checks for the audit filter rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schema typical URL text and bad input, and checks
 *   the result. Also checks that every audit action has a plain-English label.
 * RELATED REQUIREMENT: Section 5.4 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { AUDIT_ACTION_LABELS, AUDIT_ACTIONS } from '../auditActions';
import { auditExportQuerySchema, auditQuerySchema } from './audit';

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

  it('trims the person filter and refuses a very long one', () => {
    expect(auditQuerySchema.parse({ actor: '  Kofi  ' }).actor).toBe('Kofi');
    expect(auditQuerySchema.safeParse({ actor: 'x'.repeat(61) }).success).toBe(false);
  });
});

describe('auditExportQuerySchema', () => {
  it('accepts the same filters but ignores paging', () => {
    const query = auditExportQuerySchema.parse({
      action: 'STATUS_CHANGED',
      actor: 'Kofi',
      limit: '5',
      cursor: '9',
    });
    expect(query.action).toBe('STATUS_CHANGED');
    expect(query).not.toHaveProperty('limit');
    expect(query).not.toHaveProperty('cursor');
  });
});

describe('AUDIT_ACTION_LABELS', () => {
  it('has a non-empty plain-English label for every action', () => {
    for (const action of AUDIT_ACTIONS) {
      expect(AUDIT_ACTION_LABELS[action].length).toBeGreaterThan(0);
    }
    expect(Object.keys(AUDIT_ACTION_LABELS)).toHaveLength(AUDIT_ACTIONS.length);
  });
});
