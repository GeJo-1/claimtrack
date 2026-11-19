/**
 * ============================================================
 * FILE: server/src/tests/testDatabase.ts
 * PURPOSE: Works out which database the tests use: always "claimtrack_test", never the demo one.
 * USED BY: server/vitest.config.ts and server/src/tests/globalSetup.ts.
 * HOW IT WORKS (plain English): 1) reads the normal database address from .env 2) swaps only the
 *   database NAME for claimtrack_test, keeping the same user, password and server.
 * RELATED REQUIREMENT: Section 9 (tests must not touch demo data)
 * ============================================================
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// ------------------------------------------------------------
// SECTION 1: Names and paths
// ------------------------------------------------------------
export const TEST_DATABASE_NAME = 'claimtrack_test';

/** The project root. Tests are always started from the server folder (by "npm test"). */
export function projectRoot(): string {
  const root = resolve(process.cwd(), '..');
  if (!existsSync(resolve(root, 'prisma', 'schema.prisma'))) {
    throw new Error('Start the tests with "npm test" so they run from the right folder.');
  }
  return root;
}

// ------------------------------------------------------------
// SECTION 2: The test database address
// ------------------------------------------------------------
/** Returns the database address for tests (the .env address with the database name replaced). */
export function getTestDatabaseUrl(): string {
  const envFile = resolve(projectRoot(), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is missing from your .env file.');

  const url = new URL(base);
  url.pathname = `/${TEST_DATABASE_NAME}`;
  return url.toString();
}
