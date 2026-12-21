/**
 * ============================================================
 * FILE: server/src/tests/staffRules.test.ts
 * PURPOSE: Quick checks of the small rules behind the staff queue (no database needed).
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): age groups are checked against a fixed "now", the search box is
 *   checked for how it splits words, and the document checklist is checked for its score.
 * RELATED REQUIREMENT: Section 5.3 (staff queue, completeness score); Section 9 (tests)
 * ============================================================
 */

import { staffQueueQuerySchema } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { buildChecklist } from '../staff/checklist';
import {
  ageBucketRange,
  buildQueueOrderBy,
  buildQueueWhere,
  searchTokens,
} from '../staff/queueQuery';

const NOW = new Date('2026-12-21T12:00:00.000Z');
const DAY = 86_400_000;
const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY);

describe('ageBucketRange', () => {
  it('uses whole-day edges that do not overlap', () => {
    expect(ageBucketRange('0-3', NOW)).toEqual({ gt: daysAgo(4) });
    expect(ageBucketRange('4-7', NOW)).toEqual({ gt: daysAgo(8), lte: daysAgo(4) });
    expect(ageBucketRange('8-14', NOW)).toEqual({ gt: daysAgo(15), lte: daysAgo(8) });
    expect(ageBucketRange('15plus', NOW)).toEqual({ lte: daysAgo(15) });
  });
});

describe('searchTokens', () => {
  it('splits on spaces, drops blanks and keeps at most five words', () => {
    expect(searchTokens('  kojo   appiah ')).toEqual(['kojo', 'appiah']);
    expect(searchTokens(undefined)).toEqual([]);
    expect(searchTokens('a b c d e f g')).toHaveLength(5);
  });
});

describe('buildQueueWhere and buildQueueOrderBy', () => {
  it('always excludes drafts and ends the sort with the id', () => {
    const query = staffQueueQuerySchema.parse({});
    expect(JSON.stringify(buildQueueWhere(query, 'u1', NOW))).toContain('DRAFT');
    expect(buildQueueOrderBy('priority', 'desc')).toEqual([{ priority: 'desc' }, { id: 'asc' }]);
    expect(buildQueueOrderBy('updated', 'asc').at(-1)).toEqual({ id: 'asc' });
  });

  it('turns "me" into the signed-in person', () => {
    const query = staffQueueQuerySchema.parse({ assignee: 'me' });
    expect(JSON.stringify(buildQueueWhere(query, 'officer-123', NOW))).toContain('officer-123');
  });
});

describe('buildChecklist', () => {
  const items = [
    { id: 'a', name: 'Police report', description: null, isRequired: true },
    { id: 'b', name: 'Photos', description: null, isRequired: true },
    { id: 'c', name: 'Repair estimate', description: null, isRequired: false },
  ];

  it('scores only the required items and counts files per item', () => {
    const result = buildChecklist(items, [
      { requiredDocumentId: 'a' },
      { requiredDocumentId: 'a' },
      { requiredDocumentId: 'c' },
      { requiredDocumentId: null },
    ]);
    expect(result.completeness).toEqual({ required: 2, received: 1, percent: 50 });
    expect(result.items.map((item) => item.fileCount)).toEqual([2, 0, 1]);
  });

  it('is 100% when nothing is required', () => {
    expect(buildChecklist([], []).completeness).toEqual({ required: 0, received: 0, percent: 100 });
  });
});
