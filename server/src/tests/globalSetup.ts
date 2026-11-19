/**
 * ============================================================
 * FILE: server/src/tests/globalSetup.ts
 * PURPOSE: Prepares a clean, seeded test database ONCE before any test runs.
 * USED BY: Vitest (named in server/vitest.config.ts).
 * HOW IT WORKS (plain English): 1) double-checks the target really is the test database
 *   2) rebuilds it from the real migrations 3) fills it with the real seed data. If either
 *   step fails, no test runs. This takes a little while on each run, by design.
 * RELATED REQUIREMENT: Section 9 (tests: repeatable from a clean state)
 * ============================================================
 */

import { execSync } from 'node:child_process';
import { getTestDatabaseUrl, projectRoot, TEST_DATABASE_NAME } from './testDatabase';

/** Runs once before all tests. */
export default function setup(): void {
  const url = getTestDatabaseUrl();

  // Safety lock: a reset wipes the database, so be certain which one it is.
  if (new URL(url).pathname !== `/${TEST_DATABASE_NAME}`) {
    throw new Error('Refusing to continue: the target database is not the test database.');
  }

  const root = projectRoot();
  const env = { ...process.env, DATABASE_URL: url };

  console.log('\n[tests] Rebuilding the test database from the migrations...');
  execSync('npx prisma migrate reset --force', { cwd: root, env, stdio: 'inherit' });

  console.log('\n[tests] Seeding the test database...');
  execSync('npx tsx prisma/seed.ts', { cwd: root, env, stdio: 'inherit' });
}
