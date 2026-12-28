/**
 * ============================================================
 * FILE: client/src/auth/portals.test.ts
 * PURPOSE: Proves the three sign-in "doors" are described consistently and that signed-out visitors are
 *   sent to the right one.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): checks every role belongs to a door, the sign-in addresses are all different,
 *   and that trying to open a staff, administration or customer page sends a signed-out visitor to the
 *   matching sign-in page.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.1 (authentication); Section 9 (tests)
 * ============================================================
 */

import { PORTAL_ROLES, PORTALS, ROLES } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { loginPathFor, PORTAL_PAGES, portalForRole } from './portals';

describe('the three doors', () => {
  it('describes every portal, each with its own sign-in address', () => {
    const paths = PORTALS.map((portal) => PORTAL_PAGES[portal].loginPath);
    expect(new Set(paths).size).toBe(PORTALS.length);
    expect(paths).toEqual(['/login', '/staff-login', '/admin-login']);
  });

  it('gives customers and staff a landing page, and administrators none', () => {
    expect(PORTAL_PAGES.customer.landingPath).toBe('/');
    expect(PORTAL_PAGES.staff.landingPath).toBe('/staff-portal');
    expect(PORTAL_PAGES.admin.landingPath).toBeNull();
  });

  it('offers demo shortcuts only for the people who belong to that door', () => {
    expect(PORTAL_PAGES.customer.demoAccounts.map((a) => a.label)).toEqual(['Customer']);
    expect(PORTAL_PAGES.staff.demoAccounts.map((a) => a.label)).toEqual([
      'Claims officer',
      'Supervisor',
    ]);
    expect(PORTAL_PAGES.admin.demoAccounts.map((a) => a.label)).toEqual(['Administrator']);
  });

  it('sends each role to the door that matches the server rules', () => {
    for (const role of ROLES) {
      expect(PORTAL_ROLES[portalForRole(role)]).toContain(role);
    }
    expect(portalForRole('CLAIMS_OFFICER')).toBe('staff');
    expect(portalForRole('SUPERVISOR')).toBe('staff');
    expect(portalForRole('ADMIN')).toBe('admin');
    expect(portalForRole('CUSTOMER')).toBe('customer');
  });
});

describe('loginPathFor', () => {
  it('sends staff areas to the staff sign-in page', () => {
    expect(loginPathFor('/staff')).toBe('/staff-login');
    expect(loginPathFor('/staff/claims/abc')).toBe('/staff-login');
    expect(loginPathFor('/manage/audit')).toBe('/staff-login');
  });

  it('sends administration to the administrator sign-in page', () => {
    expect(loginPathFor('/admin')).toBe('/admin-login');
    expect(loginPathFor('/admin/users')).toBe('/admin-login');
  });

  it('sends everything else to the customer sign-in page', () => {
    expect(loginPathFor('/claims')).toBe('/login');
    expect(loginPathFor('/claims/new')).toBe('/login');
    expect(loginPathFor('/notifications')).toBe('/login');
  });

  it('does not mistake the public portal pages for the signed-in areas', () => {
    expect(loginPathFor('/staff-portal')).toBe('/login');
    expect(loginPathFor('/admin-login')).toBe('/login');
  });
});
