/**
 * ============================================================
 * FILE: client/src/manage/auditQuery.test.ts
 * PURPOSE: Proves the audit filter boxes become the right web address text.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds filter sets to the converter and checks the text: empty boxes are
 *   left out, spaces are trimmed, a "from" day starts at midnight and a "to" day ends at the last
 *   millisecond (UTC), and the filter count ignores blanks.
 * RELATED REQUIREMENT: Section 5.4 (audit viewer filters); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { auditFilterQuery, countAuditFilters, NO_AUDIT_FILTERS } from './auditQuery';

describe('auditFilterQuery', () => {
  it('is empty when nothing is filled in', () => {
    expect(auditFilterQuery(NO_AUDIT_FILTERS)).toBe('');
    expect(countAuditFilters(NO_AUDIT_FILTERS)).toBe(0);
  });

  it('names each filter the way the server expects, trimming spaces', () => {
    const query = new URLSearchParams(
      auditFilterQuery({
        ...NO_AUDIT_FILTERS,
        action: 'STATUS_CHANGED',
        role: 'SUPERVISOR',
        person: '  Kofi ',
        claim: ' CLM-2026 ',
      }),
    );
    expect(query.get('action')).toBe('STATUS_CHANGED');
    expect(query.get('actorRole')).toBe('SUPERVISOR');
    expect(query.get('actor')).toBe('Kofi');
    expect(query.get('claimReference')).toBe('CLM-2026');
  });

  it('covers a whole day at each end of the date range', () => {
    const query = new URLSearchParams(
      auditFilterQuery({ ...NO_AUDIT_FILTERS, from: '2026-12-01', to: '2026-12-05' }),
    );
    expect(query.get('from')).toBe('2026-12-01T00:00:00.000Z');
    expect(query.get('to')).toBe('2026-12-05T23:59:59.999Z');
  });

  it('counts only filters that are filled in', () => {
    expect(
      countAuditFilters({
        ...NO_AUDIT_FILTERS,
        action: 'LOGOUT',
        person: '   ',
        from: '2026-12-01',
      }),
    ).toBe(2);
  });
});
