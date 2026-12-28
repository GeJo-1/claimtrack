/**
 * ============================================================
 * FILE: server/src/security/temporaryPassword.ts
 * PURPOSE: Makes the one-time starting password that an administrator hands to a new or locked-out person.
 * USED BY: server/src/users/adminUsers.ts (creating an account, resetting a password).
 * HOW IT WORKS (plain English): 1) the password is random, made with the computer's secure random
 *   number generator (never Math.random) 2) it is 12 characters in three groups of four, for example
 *   "Kx7m-Pq4t-Wz9d", with 4 digits and 8 letters mixed together 3) look-alike characters (0 O, 1 l I)
 *   are left out, so it can be read out loud or copied by hand 4) it always satisfies the normal password
 *   rules (at least 10 characters, a letter and a number). The password is shown once and only its
 *   scrambled form is stored.
 * RELATED REQUIREMENT: Section 5.1 (passwords); Section 5.2 (user management)
 * ============================================================
 */

import { randomInt } from 'node:crypto';

// ------------------------------------------------------------
// SECTION 1: The characters allowed (no look-alikes)
// ------------------------------------------------------------
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; // no I, O, l
const DIGITS = '23456789'; // no 0, 1

const pick = (characters: string): string => characters[randomInt(characters.length)] ?? 'x';

// ------------------------------------------------------------
// SECTION 2: Making one
// ------------------------------------------------------------
/** Returns a new random password such as "Kx7m-Pq4t-Wz9d". */
export function generateTemporaryPassword(): string {
  // 4 digits and 8 letters, then shuffled so the digits are not always in the same places.
  const characters = [
    ...Array.from({ length: 4 }, () => pick(DIGITS)),
    ...Array.from({ length: 8 }, () => pick(LETTERS)),
  ];
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [characters[index], characters[other]] = [characters[other] ?? 'x', characters[index] ?? 'x'];
  }
  const text = characters.join('');
  return `${text.slice(0, 4)}-${text.slice(4, 8)}-${text.slice(8, 12)}`;
}
