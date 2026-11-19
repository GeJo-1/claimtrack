/**
 * ============================================================
 * FILE: shared/src/schemas/auth.test.ts
 * PURPOSE: Automatic checks for the login and registration rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): each test feeds a schema good or bad input and checks
 *   the result is what we promised.
 * RELATED REQUIREMENT: Section 5.1 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { fieldErrorsFromZod } from '../errors';
import { ghanaPhoneSchema, loginSchema, passwordSchema, registerSchema } from './auth';

const validRegistration = {
  firstName: 'Ama',
  lastName: 'Mensah',
  email: '  Ama.Mensah@Example.com ',
  phone: '024 123 4567',
  password: 'ClaimTrack#2026',
  confirmPassword: 'ClaimTrack#2026',
  acceptPrivacyNotice: true,
};

describe('loginSchema', () => {
  it('trims and lower-cases the email, and accepts the demo domain', () => {
    const result = loginSchema.parse({ email: ' KOJO.APPIAH@claimtrack.demo ', password: 'x' });
    expect(result.email).toBe('kojo.appiah@claimtrack.demo');
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
  });

  it('drops unknown fields such as "role"', () => {
    const result = loginSchema.parse({ email: 'a@b.com', password: 'x', role: 'ADMIN' });
    expect(result).not.toHaveProperty('role');
  });
});

describe('passwordSchema', () => {
  it('accepts the demo password', () => {
    expect(passwordSchema.safeParse('ClaimTrack#2026').success).toBe(true);
  });
  it('rejects short passwords', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false);
  });
  it('rejects passwords without a number', () => {
    expect(passwordSchema.safeParse('onlyletterslong').success).toBe(false);
  });
  it('rejects very common passwords', () => {
    expect(passwordSchema.safeParse('Password123').success).toBe(false);
  });
  it('rejects absurdly long passwords', () => {
    expect(passwordSchema.safeParse('a1'.repeat(100)).success).toBe(false);
  });
});

describe('ghanaPhoneSchema', () => {
  it('turns local and international forms into one standard form', () => {
    expect(ghanaPhoneSchema.parse('024 123 4567')).toBe('+233241234567');
    expect(ghanaPhoneSchema.parse('+233 24 123 4567')).toBe('+233241234567');
  });
  it('rejects numbers that are not Ghanaian mobile length', () => {
    expect(ghanaPhoneSchema.safeParse('12345').success).toBe(false);
  });
});

describe('registerSchema', () => {
  it('accepts a valid registration and cleans it', () => {
    const result = registerSchema.parse(validRegistration);
    expect(result.email).toBe('ama.mensah@example.com');
    expect(result.phone).toBe('+233241234567');
  });

  it('reports mismatched passwords against the confirmPassword field', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      confirmPassword: 'different1',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).confirmPassword).toEqual(['Passwords do not match.']);
    }
  });

  it('requires the privacy notice to be accepted', () => {
    const result = registerSchema.safeParse({ ...validRegistration, acceptPrivacyNotice: false });
    expect(result.success).toBe(false);
  });
});
