/**
 * ============================================================
 * FILE: server/src/tests/setup.ts
 * PURPOSE: Runs at the start of EVERY test file: a second safety lock, and tidy-up at the end.
 * USED BY: Vitest (named in server/vitest.config.ts).
 * HOW IT WORKS (plain English): 1) asks the database which database it is connected to, and stops
 *   everything if the name does not end in "_test" 2) closes the connection when the file is done.
 * RELATED REQUIREMENT: Section 9 (tests must not touch demo data)
 * ============================================================
 */

import { afterAll, beforeAll } from 'vitest';
import { prisma } from '../db/prisma';

beforeAll(async () => {
  const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  const name = rows[0]?.name ?? 'unknown';
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run: the tests are connected to "${name}", which is not a test database.`,
    );
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});
