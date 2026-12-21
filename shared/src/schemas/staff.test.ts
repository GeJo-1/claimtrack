/**
 * ============================================================
 * FILE: shared/src/schemas/staff.test.ts
 * PURPOSE: Automatic checks for the queue's filter rules and the assign rule.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas typical web-address text and bad input, and checks the result.
 * RELATED REQUIREMENT: Section 5.3 (staff queue) and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { assignClaimSchema, staffQueueQuerySchema } from './staff';

describe('staffQueueQuerySchema', () => {
  it('fills in the defaults when nothing is given', () => {
    const query = staffQueueQuerySchema.parse({});
    expect(query).toMatchObject({
      scope: 'all',
      sort: 'updated',
      order: 'desc',
      page: 1,
      pageSize: 25,
    });
    expect(query.status).toBeUndefined();
  });

  it('turns web-address text into numbers and keeps the filters', () => {
    const query = staffQueueQuerySchema.parse({
      status: 'UNDER_REVIEW',
      assignee: 'me',
      age: '15plus',
      page: '3',
      pageSize: '10',
      q: '  kojo  ',
    });
    expect(query).toMatchObject({
      status: 'UNDER_REVIEW',
      assignee: 'me',
      age: '15plus',
      page: 3,
      pageSize: 10,
      q: 'kojo',
    });
  });

  it('accepts "unassigned" or one officer id for the assignee, and nothing else', () => {
    const id = '3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10';
    expect(staffQueueQuerySchema.safeParse({ assignee: 'unassigned' }).success).toBe(true);
    expect(staffQueueQuerySchema.safeParse({ assignee: id }).success).toBe(true);
    expect(staffQueueQuerySchema.safeParse({ assignee: 'everyone' }).success).toBe(false);
  });

  it('refuses things that are not on the lists', () => {
    expect(staffQueueQuerySchema.safeParse({ sort: 'password' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ order: 'sideways' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ age: '99' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ priority: 'URGENT' }).success).toBe(false);
  });

  it('refuses a page size above 100, a page below 1 and a very long search', () => {
    expect(staffQueueQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(staffQueueQuerySchema.safeParse({ q: 'a'.repeat(81) }).success).toBe(false);
  });
});

describe('assignClaimSchema', () => {
  it('needs an officer id that looks like an id', () => {
    const id = '3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10';
    expect(assignClaimSchema.safeParse({ officerId: id }).success).toBe(true);
    expect(assignClaimSchema.safeParse({ officerId: 'kofi' }).success).toBe(false);
    expect(assignClaimSchema.safeParse({}).success).toBe(false);
  });
});
