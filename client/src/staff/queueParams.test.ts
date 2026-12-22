/**
 * ============================================================
 * FILE: client/src/staff/queueParams.test.ts
 * PURPOSE: Automatic checks of how the queue's filters travel in the web address.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): reads and writes web-address text and checks that bad values are
 *   dropped, defaults are left out, changing a filter returns to page 1, and column clicks and
 *   quick views behave.
 * RELATED REQUIREMENT: Section 5.3 (queue) and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  applyChange,
  nextSort,
  queueApiPath,
  readFilters,
  toSearchParams,
  viewChanges,
  viewOf,
} from './queueParams';

const read = (text: string) => readFilters(new URLSearchParams(text));

describe('readFilters', () => {
  it('uses the defaults for an empty address', () => {
    expect(read('')).toEqual({
      status: '',
      type: '',
      assignee: '',
      priority: '',
      age: '',
      scope: 'all',
      q: '',
      sort: 'updated',
      order: 'desc',
      page: 1,
    });
  });

  it('reads good values', () => {
    const filters = read(
      'status=UNDER_REVIEW&assignee=me&age=15plus&priority=HIGH&page=3&q=%20kojo%20',
    );
    expect(filters).toMatchObject({
      status: 'UNDER_REVIEW',
      assignee: 'me',
      age: '15plus',
      priority: 'HIGH',
      page: 3,
      q: 'kojo',
    });
  });

  it('drops anything that is not on the allowed lists', () => {
    const filters = read(
      'status=DRAFT&sort=passwordHash&order=sideways&age=99&priority=URGENT&assignee=everyone&scope=x&page=-4',
    );
    expect(filters).toMatchObject({
      status: '',
      sort: 'updated',
      order: 'desc',
      age: '',
      priority: '',
      assignee: '',
      scope: 'all',
      page: 1,
    });
  });

  it('accepts an officer id as the assignee', () => {
    const id = '3f6c1c52-8a4e-4b1b-9d0a-2f7a1d5b6c10';
    expect(read(`assignee=${id}`).assignee).toBe(id);
  });
});

describe('toSearchParams and queueApiPath', () => {
  it('writes only what differs from the defaults', () => {
    expect(toSearchParams(read('')).toString()).toBe('');
    const text = toSearchParams(
      read('status=ASSESSMENT&sort=reference&order=asc&page=2'),
    ).toString();
    expect(text).toBe('status=ASSESSMENT&sort=reference&order=asc&page=2');
  });

  it('builds the API address with the page size', () => {
    expect(queueApiPath(read(''))).toBe('/staff/claims?pageSize=25');
    expect(queueApiPath(read('assignee=unassigned&scope=open'), 10)).toBe(
      '/staff/claims?assignee=unassigned&scope=open&pageSize=10',
    );
  });
});

describe('applyChange', () => {
  it('returns to page 1 for a filter change, but not for a page change', () => {
    const start = read('status=ASSESSMENT&page=4');
    expect(applyChange(start, { priority: 'HIGH' }).page).toBe(1);
    expect(applyChange(start, { page: 5 }).page).toBe(5);
    expect(applyChange(start, { priority: 'HIGH' }).status).toBe('ASSESSMENT');
  });
});

describe('activeFilterCount', () => {
  it('counts the five drop-down filters in use', () => {
    expect(activeFilterCount(read(''))).toBe(0);
    expect(activeFilterCount(read('status=ASSESSMENT&priority=LOW&q=x&scope=open'))).toBe(2);
  });
});

describe('nextSort', () => {
  it('flips the direction on the same column and starts a new one naturally', () => {
    expect(nextSort(read(''), 'reference')).toEqual({ sort: 'reference', order: 'asc' });
    expect(nextSort(read('sort=reference&order=asc'), 'reference')).toEqual({
      sort: 'reference',
      order: 'desc',
    });
    expect(nextSort(read(''), 'priority')).toEqual({ sort: 'priority', order: 'desc' });
  });
});

describe('views', () => {
  it('recognises each quick view and nothing else', () => {
    expect(viewOf(read(''))).toBe('all');
    expect(viewOf(read('scope=open'))).toBe('open');
    expect(viewOf(read('scope=finished'))).toBe('finished');
    expect(viewOf(read('scope=open&assignee=unassigned'))).toBe('unassigned');
    expect(viewOf(read('scope=open&assignee=me'))).toBe('mine');
    expect(viewOf(read('assignee=me'))).toBeNull();
  });

  it('sets the filters for a view', () => {
    expect(viewChanges('mine')).toEqual({ scope: 'open', assignee: 'me' });
    expect(viewChanges('all')).toEqual({ scope: 'all', assignee: '' });
  });
});
