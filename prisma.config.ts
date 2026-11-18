/**
 * ============================================================
 * FILE: prisma.config.ts
 * PURPOSE: Tells the Prisma command-line tool where the schema, migrations and database are.
 * USED BY: every "npx prisma ..." command and the "npm run db:*" scripts.
 * HOW IT WORKS (plain English): 1) loads the ".env" file 2) points at our
 *   schema file and the folder where migrations are saved 3) reads the
 *   database address from DATABASE_URL.
 * RELATED REQUIREMENT: Section 3: PostgreSQL + Prisma (migrations, typed queries)
 * ============================================================
 */

import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// ------------------------------------------------------------
// SECTION 1: Prisma settings
// ------------------------------------------------------------
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: env('DATABASE_URL') },
});
