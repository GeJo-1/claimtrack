/**
 * ============================================================
 * FILE: server/src/tests/enumSync.test.ts
 * PURPOSE: Proves the fixed lists in the shared package and the lists inside the real database never drift apart.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): the website and the server read their lists of roles, claim statuses and
 *   audit actions from the shared package, while the database keeps its own copy of the same lists. If
 *   someone adds a status in one place and forgets the other, the app would fail in a confusing way, much
 *   later. This test asks the database itself (the test database, built from the same schema) for each
 *   list and compares it, word for word, with the shared one. It also checks that every claim type in the
 *   shared list exists in the database, because the claim wizard depends on them.
 * RELATED REQUIREMENT: Section 9 (a test that compares the database lists with the shared lists)
 * ============================================================
 */

import { AUDIT_ACTIONS, CLAIM_STATUSES, CLAIM_TYPE_CODES, ROLES } from '@claimtrack/shared';
import { describe, expect, it } from 'vitest';
import { prisma } from './helpers';

/** The values of one enum type inside PostgreSQL, in declared order. */
async function databaseValues(typeName: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ enumlabel: string }[]>`
    SELECT e.enumlabel
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = ${typeName}
    ORDER BY e.enumsortorder`;
  return rows.map((row) => row.enumlabel);
}

describe('database lists match the shared lists', () => {
  it.each([
    ['Role', ROLES],
    ['ClaimStatus', CLAIM_STATUSES],
    ['AuditAction', AUDIT_ACTIONS],
  ] as const)('%s has exactly the same values in both places', async (typeName, shared) => {
    const inDatabase = await databaseValues(typeName);

    expect(inDatabase.length, `${typeName} was not found in the database`).toBeGreaterThan(0);
    // Same words, whatever the order: the message says which side has the extra one.
    const missingFromDatabase = shared.filter((value) => !inDatabase.includes(value));
    const missingFromShared = inDatabase.filter(
      (value) => !(shared as readonly string[]).includes(value),
    );
    expect(missingFromDatabase, `in shared but not in the database (${typeName})`).toEqual([]);
    expect(missingFromShared, `in the database but not in shared (${typeName})`).toEqual([]);
  });

  it('keeps the claim statuses in the same life-cycle order in both places', async () => {
    expect(await databaseValues('ClaimStatus')).toEqual([...CLAIM_STATUSES]);
  });

  it('has every shared claim type in the database', async () => {
    const rows = await prisma.claimType.findMany({ select: { code: true } });
    const codes = rows.map((row) => row.code);
    expect(CLAIM_TYPE_CODES.filter((code) => !codes.includes(code))).toEqual([]);
  });
});
