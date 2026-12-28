/**
 * ============================================================
 * FILE: server/src/tests/temporaryPassword.test.ts
 * PURPOSE: Proves the one-time passwords are well formed, always acceptable to the normal password rules,
 *   free of look-alike characters and different every time.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): makes a few hundred passwords and checks each one.
 * RELATED REQUIREMENT: Section 5.1 (passwords); Section 5.2 (user management)
 * ============================================================
 */

import { passwordSchema } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { generateTemporaryPassword } from '../security/temporaryPassword';

describe('generateTemporaryPassword', () => {
  const samples = Array.from({ length: 300 }, () => generateTemporaryPassword());

  it('is three groups of four characters', () => {
    for (const password of samples)
      expect(password).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
  });

  it('always passes the normal password rules (length, a letter and a number)', () => {
    for (const password of samples) expect(passwordSchema.safeParse(password).success).toBe(true);
  });

  it('never contains look-alike characters (0, O, 1, l, I)', () => {
    for (const password of samples) expect(password.replace(/-/g, '')).not.toMatch(/[0O1lI]/);
  });

  it('has exactly four digits, mixed in with the letters', () => {
    for (const password of samples) expect(password.replace(/\D/g, '')).toHaveLength(4);
    expect(new Set(samples.map((p) => p.replace(/-/g, '').search(/\d/))).size).toBeGreaterThan(2);
  });

  it('is different every time', () => {
    expect(new Set(samples).size).toBe(samples.length);
  });
});
