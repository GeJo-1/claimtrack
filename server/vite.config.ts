/**
 * ============================================================
 * FILE: server/vitest.config.ts
 * PURPOSE: Settings for the server's automated tests.
 * USED BY: "npm test" inside the server workspace.
 * HOW IT WORKS (plain English): 1) points the tests at the test database 2) prepares it once
 *   before everything 3) runs files one at a time, because they share the database.
 * RELATED REQUIREMENT: Section 9 (tests)
 * ============================================================
 */

import { defineConfig } from 'vitest/config';
import { getTestDatabaseUrl } from './src/tests/testDatabase';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: ['./src/tests/globalSetup.ts'],
    setupFiles: ['./src/tests/setup.ts'],
    env: { DATABASE_URL: getTestDatabaseUrl() },
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
