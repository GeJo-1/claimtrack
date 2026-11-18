/**
 * ============================================================
 * FILE: server/src/config/env.ts
 * PURPOSE: Reads the settings from the ".env" file and checks every one of them.
 * USED BY: server/src/index.ts and any code that needs a setting.
 * HOW IT WORKS (plain English): 1) loads the ".env" file from the project root
 *   2) checks each setting with Zod (right type, not missing)
 *   3) if anything is wrong, prints a clear message and stops straight away,
 *   so a bad setup is caught at start-up and not in the middle of a demo.
 * RELATED REQUIREMENT: Section 3: .env.example, never commit secrets
 * ============================================================
 */

import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// ------------------------------------------------------------
// SECTION 1: Load the .env file
// What it does: copies the lines of ".env" into the program's settings.
// Why: in production the host provides real settings and there is no file; that is fine.
// ------------------------------------------------------------
try {
  process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
} catch {
  // No .env file found: rely on settings that already exist in the environment.
}

// ------------------------------------------------------------
// SECTION 2: The rules each setting must follow
// ------------------------------------------------------------
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_ORIGIN: z.string().url(),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is missing'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  UPLOAD_DIR: z.string().min(1).default('./server/storage/uploads'),
});

// ------------------------------------------------------------
// SECTION 3: Check and export
// What it does: validates process.env; on failure lists each problem and exits.
// ------------------------------------------------------------
const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('\nClaimTrack cannot start because the .env file has problems:');
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join('.') || 'setting'}: ${issue.message}`);
  }
  console.error('\nFix: copy .env.example to .env and fill in the values.\n');
  process.exit(1);
}

/** The checked settings. Use env.PORT, env.DEMO_MODE, and so on. */
export const env = result.data;
