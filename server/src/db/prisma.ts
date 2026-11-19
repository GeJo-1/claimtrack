/**
 * ============================================================
 * FILE: server/src/db/prisma.ts
 * PURPOSE: The ONE database connection the whole server shares.
 * USED BY: sessions, routes, and later the audit helper.
 * HOW IT WORKS (plain English): 1) creates the connection once, when the server starts
 *   2) exports a "Db" type that means "either the normal connection OR a transaction".
 *   Functions that accept a Db can run on their own or join a bigger all-or-nothing
 *   operation, which is how we will save a change and its audit entry together.
 * RELATED REQUIREMENT: Section 5.4 (audit written in the same transaction as the change)
 * ============================================================
 */

import { env } from '../config/env';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { createPrismaClient } from './client';

// ------------------------------------------------------------
// SECTION 1: The shared connection
// ------------------------------------------------------------
export const prisma: PrismaClient = createPrismaClient(env.DATABASE_URL);

// ------------------------------------------------------------
// SECTION 2: The "Db" type
// ------------------------------------------------------------
export type Db = PrismaClient | Prisma.TransactionClient;
