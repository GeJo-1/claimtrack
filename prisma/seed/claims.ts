/**
 * ============================================================
 * FILE: prisma/seed/claims.ts
 * PURPOSE: Creates all the synthetic claims from the plan, with their histories, in ONE transaction.
 * USED BY: prisma/seed.ts.
 * HOW IT WORKS (plain English): 1) skips if claims already exist (the audit log can never
 *   be wiped, so we never seed twice; use "npm run db:reset" for a fresh start)
 *   2) loads users and claim types 3) plans reference numbers (oldest claim = number 1)
 *   4) builds every claim 5) saves everything together; if anything fails, nothing is saved
 *   6) inserts the audit entries in time order and a few login records.
 * RELATED REQUIREMENT: Section 10: 40-60 realistic synthetic claims; Section 5.4 audit trail
 * ============================================================
 */

import type { Prisma, PrismaClient } from '../../server/src/generated/prisma/client';
import { buildClaim, type AuditRow, type BuiltClaim, type Person } from './claimBuilder';
import { CLAIM_PLAN } from './claimPlan';
import { createRng } from './random';
import { saveSeedFile } from '../../server/src/documents/storage';

const DAY = 86_400_000;

// ------------------------------------------------------------
// SECTION 1: Seed the claims
// ------------------------------------------------------------

/** Creates the claims. Returns how many were created (0 if they already existed). */
export async function seedClaims(prisma: PrismaClient): Promise<number> {
  if ((await prisma.claim.count()) > 0) {
    console.log('  Claims already exist, skipping. (Run "npm run db:reset" for a fresh start.)');
    return 0;
  }

  const users = await prisma.user.findMany({
    select: { id: true, email: true, firstName: true, lastName: true, role: true },
    orderBy: { email: 'asc' },
  });
  const people: Person[] = users.map((u) => ({
    id: u.id,
    email: u.email,
    first: u.firstName,
    last: u.lastName,
    role: u.role,
  }));
  const claimTypes = await prisma.claimType.findMany({
    select: {
      id: true,
      code: true,
      requiredDocuments: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, isRequired: true },
      },
    },
  });

  const customers = people.filter((p) => p.role === 'CUSTOMER');
  const officers = people.filter((p) => p.role === 'CLAIMS_OFFICER');
  const supervisors = people.filter((p) => p.role === 'SUPERVISOR');
  if (customers.length === 0 || officers.length === 0 || supervisors.length === 0) {
    throw new Error('Demo users are missing. Run the users seed first.');
  }

  const rng = createRng(20261118);
  const now = Date.now();

  // ---- Reference numbers: oldest submitted claim gets number 1 in its year ----
  const counters = new Map<number, number>();
  const references = new Map<number, string>();
  const submitted = CLAIM_PLAN.map((row, index) => ({ row, index }))
    .filter(({ row }) => row.status !== 'DRAFT')
    .sort((a, b) => b.row.ageDays - a.row.ageDays);
  for (const { row, index } of submitted) {
    const year = new Date(now - row.ageDays * DAY).getUTCFullYear();
    const next = (counters.get(year) ?? 0) + 1;
    counters.set(year, next);
    references.set(index, `CLM-${year}-${String(next).padStart(6, '0')}`);
  }

  // ---- Build every claim ----
  const built: BuiltClaim[] = [];
  const context = {
    now,
    rng,
    typeIdByCode: new Map(claimTypes.map((t) => [t.code, t.id])),
    requiredDocs: new Map(claimTypes.map((t) => [t.code, t.requiredDocuments])),
    customers,
    officers,
    supervisors,
    references,
    built,
  };
  for (const [index, row] of CLAIM_PLAN.entries()) built.push(buildClaim(row, index, context));

  // ---- A few login records for every user, so the audit log shows sign-ins ----
  const loginAudit: AuditRow[] = people.flatMap((person) =>
    Array.from({ length: rng.int(1, 3) }, () => ({
      createdAt: new Date(now - rng.float(0, 6) * DAY),
      action: 'LOGIN_SUCCESS' as const,
      actorId: person.id,
      actorRole: person.role,
      actorLabel: `${person.first} ${person.last}`,
      entityType: 'User',
      entityId: person.id,
    })),
  );

  // ---- Write the demo files first (named after their contents, so re-running is harmless) ----
  for (const item of built)
    for (const file of item.files) await saveSeedFile(file.storedName, file.buffer);

  // ---- Save everything or nothing ----
  await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      for (const item of built) await tx.claim.create({ data: item.claim });

      // Documents come after the claims (and their information requests) they point to.
      await tx.claimDocument.createMany({ data: built.flatMap((item) => item.documents) });

      const audit = [...built.flatMap((item) => item.audit), ...loginAudit].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      );
      await tx.auditLog.createMany({ data: audit });
      await tx.outboxMessage.createMany({ data: built.flatMap((item) => item.outbox) });

      for (const [year, lastNumber] of counters) {
        await tx.referenceCounter.upsert({
          where: { year },
          update: { lastNumber },
          create: { year, lastNumber },
        });
      }
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  return built.length;
}
