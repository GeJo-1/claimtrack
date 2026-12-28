/**
 * ============================================================
 * FILE: shared/src/schemas/profile.test.ts
 * PURPOSE: Automatic checks for the profile and change-password rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds each schema good and bad input and checks the result.
 * RELATED REQUIREMENT: Section 5.1 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { fieldErrorsFromZod } from '../errors';
import { changePasswordSchema, profileSchema } from './profile';

describe('profileSchema', () => {
  const valid = { firstName: ' Ama ', lastName: 'Mensah', phone: '024 123 4567' };

  it('cleans the name and puts the phone number in one standard form', () => {
    const result = profileSchema.parse(valid);
    expect(result).toEqual({ firstName: 'Ama', lastName: 'Mensah', phone: '+233241234567' });
  });

  it('treats an empty phone box as "no phone number"', () => {
    expect(profileSchema.parse({ ...valid, phone: '' }).phone).toBeNull();
    expect(profileSchema.parse({ ...valid, phone: '   ' }).phone).toBeNull();
  });

  it('rejects a phone number that is not a Ghana number', () => {
    expect(profileSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
  });

  it('rejects an empty name', () => {
    const result = profileSchema.safeParse({ ...valid, firstName: '  ' });
    expect(result.success).toBe(false);
  });

  it('drops anything else, so the email and the role can never be changed from here', () => {
    const result = profileSchema.parse({ ...valid, email: 'x@y.com', role: 'ADMIN' });
    expect(result).not.toHaveProperty('email');
    expect(result).not.toHaveProperty('role');
  });
});

describe('changePasswordSchema', () => {
  const valid = {
    currentPassword: 'ClaimTrack#2026',
    newPassword: 'Another#Pass2027',
    confirmPassword: 'Another#Pass2027',
  };

  it('accepts a proper change', () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it('asks for the current password', () => {
    expect(changePasswordSchema.safeParse({ ...valid, currentPassword: '' }).success).toBe(false);
  });

  it('applies the normal password rules to the new password', () => {
    for (const weak of ['short1', 'onlyletterslong', 'Password123']) {
      const result = changePasswordSchema.safeParse({
        ...valid,
        newPassword: weak,
        confirmPassword: weak,
      });
      expect(result.success, weak).toBe(false);
    }
  });

  it('reports mismatched new passwords against the confirm field', () => {
    const result = changePasswordSchema.safeParse({ ...valid, confirmPassword: 'Different#Pass1' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).confirmPassword).toEqual(['Passwords do not match.']);
    }
  });

  it('refuses a new password that is the same as the current one', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'ClaimTrack#2026',
      newPassword: 'ClaimTrack#2026',
      confirmPassword: 'ClaimTrack#2026',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).newPassword).toEqual([
        'Choose a password that is different from your current one.',
      ]);
    }
  });
});
