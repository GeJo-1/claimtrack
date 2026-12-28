/**
 * ============================================================
 * FILE: shared/src/schemas/users.test.ts
 * PURPOSE: Automatic checks for the rules of the Users page: which roles can be handed out, what a new
 *   staff account needs, and that customers can never be created or promoted through it.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas good and bad input and checks the result.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (user management); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { fieldErrorsFromZod } from '../errors';
import { ROLES } from '../roles';
import { changeRoleSchema, createUserSchema, isStaffRole, STAFF_ROLES } from './users';

describe('STAFF_ROLES', () => {
  it('is every role except the customer', () => {
    expect([...STAFF_ROLES].sort()).toEqual(ROLES.filter((role) => role !== 'CUSTOMER').sort());
    expect(isStaffRole('CUSTOMER')).toBe(false);
    expect(isStaffRole('SUPERVISOR')).toBe(true);
  });
});

describe('createUserSchema', () => {
  const valid = {
    firstName: ' Ama ',
    lastName: 'Mensah',
    email: ' Ama.Mensah@ClaimTrack.demo ',
    phone: '024 123 4567',
    role: 'CLAIMS_OFFICER',
  };

  it('cleans the entries and puts the phone number in one standard form', () => {
    expect(createUserSchema.parse(valid)).toEqual({
      firstName: 'Ama',
      lastName: 'Mensah',
      email: 'ama.mensah@claimtrack.demo',
      phone: '+233241234567',
      role: 'CLAIMS_OFFICER',
    });
  });

  it('treats an empty phone box as "no phone number"', () => {
    expect(createUserSchema.parse({ ...valid, phone: '' }).phone).toBeNull();
  });

  it('refuses the customer role and an unknown role', () => {
    expect(createUserSchema.safeParse({ ...valid, role: 'CUSTOMER' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, role: 'OWNER' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, role: undefined }).success).toBe(false);
  });

  it('has no password field: a password sent along is thrown away', () => {
    const result = createUserSchema.parse({ ...valid, password: 'Hack#Password1' });
    expect(result).not.toHaveProperty('password');
  });

  it('says which fields are wrong', () => {
    const result = createUserSchema.safeParse({
      ...valid,
      firstName: '',
      email: 'nope',
      phone: '12',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = fieldErrorsFromZod(result.error);
      expect(errors.firstName).toBeTruthy();
      expect(errors.email).toBeTruthy();
      expect(errors.phone).toBeTruthy();
    }
  });
});

describe('changeRoleSchema', () => {
  it('accepts the three staff roles only', () => {
    for (const role of STAFF_ROLES) expect(changeRoleSchema.safeParse({ role }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ role: 'CUSTOMER' }).success).toBe(false);
  });
});
