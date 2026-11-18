/**
 * ============================================================
 * FILE: server/src/db/client.ts
 * PURPOSE: Creates the Prisma database client (the object the code uses to read and write data).
 * USED BY: the seed script now, and every API service later.
 * HOW IT WORKS (plain English): Prisma 7 needs a "driver adapter" for PostgreSQL;
 *   this file wires the adapter to the database address and returns the client.
 * RELATED REQUIREMENT: Section 3: PostgreSQL + Prisma
 * ============================================================
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

// ------------------------------------------------------------
// SECTION 1: Create the client
// ------------------------------------------------------------

/** Takes the database address (DATABASE_URL); returns a ready-to-use client. */
export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
