/**
 * ============================================================
 * FILE: shared/src/permissionInvariants.test.ts
 * PURPOSE: Proves the permission matrix keeps the promises the brief makes about who can never do what.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): the matrix is just a table, so a careless edit could quietly give a role
 *   a power it must never have. These tests state the rules that must hold whatever else changes:
 *   the administrator never touches claim contents, customers never get staff or oversight powers,
 *   officers never get supervisor powers, a supervisor can do everything an officer can, only the
 *   administrator manages users and settings, and no permission is left that nobody holds.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (role-based access); Goal 4 (accountability); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { can, PERMISSIONS, ROLE_PERMISSIONS, type Permission } from './permissions';
import { ROLES } from './roles';

const holders = (permission: Permission) => ROLES.filter((role) => can(role, permission));

describe('permission matrix promises', () => {
  it('lets the administrator run the system but never see or change claim contents', () => {
    const claimWork: Permission[] = [
      'claim:create',
      'claim:view:own',
      'claim:edit:own-draft',
      'claim:view:any',
      'claim:take',
      'claim:advance',
      'claim:assign',
      'document:upload:own',
      'info:respond',
      'info:request',
      'note:add',
      'decision:recommend',
      'decision:resolve',
      'settlement:record',
    ];
    for (const permission of claimWork) expect(can('ADMIN', permission), permission).toBe(false);
  });

  it('gives customers only their own claims, never staff or oversight powers', () => {
    const forbidden: Permission[] = [
      'claim:view:any',
      'claim:take',
      'claim:advance',
      'claim:assign',
      'note:add',
      'info:request',
      'decision:recommend',
      'decision:resolve',
      'settlement:record',
      'dashboard:view',
      'audit:view',
      'user:manage',
      'settings:manage',
    ];
    for (const permission of forbidden) expect(can('CUSTOMER', permission), permission).toBe(false);
  });

  it('keeps supervisor powers away from claims officers', () => {
    const supervisorOnly: Permission[] = [
      'claim:assign',
      'decision:resolve',
      'dashboard:view',
      'audit:view',
    ];
    for (const permission of supervisorOnly)
      expect(can('CLAIMS_OFFICER', permission), permission).toBe(false);
    expect(can('CLAIMS_OFFICER', 'user:manage')).toBe(false);
    expect(can('CLAIMS_OFFICER', 'settings:manage')).toBe(false);
  });

  it('lets a supervisor do everything an officer can', () => {
    for (const permission of ROLE_PERMISSIONS.CLAIMS_OFFICER) {
      expect(can('SUPERVISOR', permission), permission).toBe(true);
    }
  });

  it('lets only the administrator manage users and settings', () => {
    expect(holders('user:manage')).toEqual(['ADMIN']);
    expect(holders('settings:manage')).toEqual(['ADMIN']);
  });

  it('lets only supervisors assign claims and settle decisions', () => {
    expect(holders('claim:assign')).toEqual(['SUPERVISOR']);
    expect(holders('decision:resolve')).toEqual(['SUPERVISOR']);
  });

  it('lets only supervisors and administrators see the dashboard and the audit log', () => {
    expect(holders('dashboard:view')).toEqual(['SUPERVISOR', 'ADMIN']);
    expect(holders('audit:view')).toEqual(['SUPERVISOR', 'ADMIN']);
  });

  it('has no permission that nobody holds, and no role holding a permission twice', () => {
    for (const permission of PERMISSIONS)
      expect(holders(permission).length, permission).toBeGreaterThan(0);
    for (const role of ROLES) {
      expect(new Set(ROLE_PERMISSIONS[role]).size, role).toBe(ROLE_PERMISSIONS[role].length);
    }
  });
});
