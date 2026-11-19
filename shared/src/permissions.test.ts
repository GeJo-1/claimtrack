/**
 * ============================================================
 * FILE: shared/src/permissions.test.ts
 * PURPOSE: Automatic checks that the permission matrix says what we promise.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): each test states a rule of the system, for example "only a
 *   supervisor can make the final decision", and fails if the matrix ever breaks it.
 * RELATED REQUIREMENT: Section 5.2 and Section 9 (permission matrix tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_PERMISSIONS, can, type Permission } from './permissions';
import { ROLES } from './roles';

const STAFF_ONLY: Permission[] = [
  'claim:view:any',
  'claim:take',
  'claim:advance',
  'note:add',
  'info:request',
  'decision:recommend',
  'decision:resolve',
  'settlement:record',
  'claim:assign',
  'dashboard:view',
  'audit:view',
  'user:manage',
  'settings:manage',
];

describe('permission matrix', () => {
  it('has an entry for every role', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it('lists each permission at most once per role, and only known ones', () => {
    for (const role of ROLES) {
      const list = ROLE_PERMISSIONS[role];
      expect(new Set(list).size).toBe(list.length);
      for (const permission of list) expect(PERMISSIONS).toContain(permission);
    }
  });

  it('gives customers no staff or administrator power', () => {
    for (const permission of STAFF_ONLY) expect(can('CUSTOMER', permission)).toBe(false);
  });

  it('only a supervisor can make the final decision', () => {
    for (const role of ROLES) expect(can(role, 'decision:resolve')).toBe(role === 'SUPERVISOR');
  });

  it('only a supervisor can assign claims to other people', () => {
    for (const role of ROLES) expect(can(role, 'claim:assign')).toBe(role === 'SUPERVISOR');
  });

  it('administrators have no power over claim contents', () => {
    const claimPowers = PERMISSIONS.filter((p) =>
      /^(claim|note|info|decision|settlement|document):/.test(p),
    );
    for (const permission of claimPowers) expect(can('ADMIN', permission)).toBe(false);
  });

  it('officers cannot manage users, settings or the final decision', () => {
    for (const permission of [
      'user:manage',
      'settings:manage',
      'decision:resolve',
      'audit:view',
    ] as const) {
      expect(can('CLAIMS_OFFICER', permission)).toBe(false);
    }
  });

  it('staff cannot act as customers', () => {
    for (const role of ['CLAIMS_OFFICER', 'SUPERVISOR', 'ADMIN'] as const) {
      expect(can(role, 'claim:create')).toBe(false);
      expect(can(role, 'claim:view:own')).toBe(false);
    }
  });
});
