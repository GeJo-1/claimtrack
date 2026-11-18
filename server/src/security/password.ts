/**
 * ============================================================
 * FILE: server/src/security/password.ts
 * PURPOSE: Hashes and checks passwords with Argon2id, the recommended modern method.
 * USED BY: the seed (demo accounts) and the login/register routes (Stage 3).
 * HOW IT WORKS (plain English): 1) hashPassword turns a password into a long
 *   scrambled string that cannot be turned back into the password
 *   2) verifyPassword checks a typed password against the stored string
 *   3) each hash includes its own random "salt", so two people with the same
 *   password get different hashes. Plain passwords are never stored or logged.
 * RELATED REQUIREMENT: Section 3 and 8: Argon2id password hashing
 * ============================================================
 */

import { hash, verify } from '@node-rs/argon2';

// ------------------------------------------------------------
// SECTION 1: Settings
// What it does: memory and time costs recommended as a minimum by OWASP for Argon2id.
// Why: deliberately slow and memory-hungry, so guessing millions of passwords is expensive.
// ------------------------------------------------------------
const HASH_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// ------------------------------------------------------------
// SECTION 2: Functions
// ------------------------------------------------------------

/** Takes a plain password; returns the hash string to store in the database. */
export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, HASH_OPTIONS);
}

/** Returns true only if the plain password matches the stored hash. Never throws. */
export async function verifyPassword(storedHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}
