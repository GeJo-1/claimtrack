/**
 * ============================================================
 * FILE: server/src/tests/permissionMatrix.test.ts
 * PURPOSE: Proves the real screens' data addresses obey the permission matrix, for every role.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): the permission matrix (shared/src/permissions.ts) says what each role
 *   may do. This test takes a list of real addresses, each with the one permission it needs, signs in as
 *   each of the four roles, and calls every address as every role. The rule is simple and has no
 *   exceptions: if the matrix says the role has the permission the answer must be 200 ("here you go"); if
 *   not it must be 403 ("not for you"); and with no sign-in at all it must be 401. So if someone later
 *   loosens an address, or changes the matrix, a test fails and says exactly which role and address.
 * RELATED REQUIREMENT: Section 5.2 (role-based access); Section 9 (permission-matrix verification)
 * ============================================================
 */

import { can, ROLES, type Permission, type Role } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, EMAILS, signIn, type Session } from './helpers';

// ------------------------------------------------------------
// SECTION 1: The addresses under test, each with the permission it needs
// ------------------------------------------------------------
const ENDPOINTS: readonly { path: string; permission: Permission }[] = [
  { path: '/api/staff/claims', permission: 'claim:view:any' },
  { path: '/api/staff/activity', permission: 'claim:view:any' },
  { path: '/api/staff/approvals', permission: 'decision:resolve' },
  { path: '/api/staff/dashboard', permission: 'dashboard:view' },
  { path: '/api/staff/sla', permission: 'dashboard:view' },
  { path: '/api/staff/insights', permission: 'dashboard:view' },
  { path: '/api/staff/reports/claims.csv', permission: 'dashboard:view' },
  { path: '/api/audit', permission: 'audit:view' },
  { path: '/api/audit/export', permission: 'audit:view' },
];

const EMAIL_FOR: Record<Role, string> = {
  CUSTOMER: EMAILS.customer,
  CLAIMS_OFFICER: EMAILS.officer,
  SUPERVISOR: EMAILS.supervisor,
  ADMIN: EMAILS.admin,
};

// ------------------------------------------------------------
// SECTION 2: The checks
// ------------------------------------------------------------
const sessions = {} as Record<Role, Session>;

beforeAll(async () => {
  for (const role of ROLES) sessions[role] = await signIn(EMAIL_FOR[role]);
});

describe('every address obeys the permission matrix', () => {
  const cases = ROLES.flatMap((role) => ENDPOINTS.map((endpoint) => ({ role, ...endpoint })));

  it.each(cases)('$role and $path (needs $permission)', async ({ role, path, permission }) => {
    const res = await sessions[role].agent.get(path);
    expect(res.status).toBe(can(role, permission) ? 200 : 403);
  });
});

describe('nothing is reachable without signing in', () => {
  it.each(ENDPOINTS)('$path answers 401 to a stranger', async ({ path }) => {
    expect((await request(app).get(path)).status).toBe(401);
  });
});
