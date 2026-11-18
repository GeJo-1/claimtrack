/**
 * ============================================================
 * FILE: prisma/seed.ts
 * PURPOSE: The seed runner: fills the database with reference data and demo users.
 * USED BY: "npm run db:seed" (and "npm run db:reset", which wipes and re-seeds).
 * HOW IT WORKS (plain English): 1) loads .env 2) refuses to run in production
 *   (this is synthetic demo data) 3) runs each seed part in order 4) prints
 *   a short summary. Part 2 (synthetic claims) is added in the next step.
 * RELATED REQUIREMENT: Section 10: seed data; Section 8: synthetic data only
 * ============================================================
 */

import 'dotenv/config';
import { createPrismaClient } from '../server/src/db/client';
import { seedReferenceData } from './seed/referenceData';
import { seedUsers } from './seed/users';
import { seedClaims } from './seed/claims';

// ------------------------------------------------------------
// SECTION 1: Safety checks
// What it does: stops early if the settings are missing or this looks like production.
// Why: demo accounts with a shared password must never exist in a real system.
// ------------------------------------------------------------
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is missing. Copy .env.example to .env first.');
if (process.env.NODE_ENV === 'production')
  throw new Error('Refusing to seed demo data in production.');

const prisma = createPrismaClient(connectionString);

// ------------------------------------------------------------
// SECTION 2: Run the seed
// ------------------------------------------------------------
async function main(): Promise<void> {
  console.log('Seeding reference data…');
  await seedReferenceData(prisma);

  console.log('Seeding demo users…');
  const userCount = await seedUsers(prisma);

  console.log('Seeding synthetic claims…');
  const claimCount = await seedClaims(prisma);

  const auditCount = await prisma.auditLog.count();
  console.log(
    `Done. Users: ${userCount}. New claims: ${claimCount}. Audit entries: ${auditCount}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
