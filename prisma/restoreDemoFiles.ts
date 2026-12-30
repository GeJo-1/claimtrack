/**
 * ============================================================
 * FILE: prisma/restoreDemoFiles.ts
 * PURPOSE: Puts back the demo documents whose files are missing from the private storage folder.
 * USED BY: the live site's start command (render.yaml), just before the server starts.
 * HOW IT WORKS (plain English): 1) the free host wipes its disk every time the site restarts or
 *   wakes up, but the database still lists every demo document 2) for each listed document
 *   whose file is missing, we rebuild the exact synthetic file (see seed/findSeedFile.ts) and
 *   save it under its stored name 3) files that are not demo files (real uploads made while
 *   testing) cannot be rebuilt and are left alone; their download says "not available right
 *   now" 4) it never stops the site from starting: any problem is only printed.
 * RELATED REQUIREMENT: Deployment for review; Section 5.3 (documents); synthetic data only
 * ============================================================
 */

import 'dotenv/config';
import { access } from 'node:fs/promises';
import { createPrismaClient } from '../server/src/db/client';
import { saveSeedFile, storedFilePath } from '../server/src/documents/storage';
import { findSeedFile } from './seed/findSeedFile';

// ------------------------------------------------------------
// SECTION 1: Does the file exist?
// ------------------------------------------------------------
async function fileExists(storedName: string): Promise<boolean> {
  try {
    await access(storedFilePath(storedName));
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------
// SECTION 2: Restore what is missing
// ------------------------------------------------------------
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is missing.');
  const prisma = createPrismaClient(connectionString);

  try {
    const documents = await prisma.claimDocument.findMany({
      select: {
        storedName: true,
        requiredDocument: { select: { name: true } },
        claim: { select: { reference: true } },
      },
    });

    let restored = 0;
    let alreadyThere = 0;
    let notRebuildable = 0;
    for (const document of documents) {
      if (await fileExists(document.storedName)) {
        alreadyThere++;
        continue;
      }
      const file = findSeedFile({
        storedName: document.storedName,
        requiredName: document.requiredDocument?.name ?? null,
        reference: document.claim.reference,
      });
      if (!file) {
        notRebuildable++;
        continue;
      }
      await saveSeedFile(file.storedName, file.buffer);
      restored++;
    }
    console.log(
      `Demo documents: ${restored} restored, ${alreadyThere} already present, ${notRebuildable} not rebuildable (of ${documents.length}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Never block the site from starting because of this.
  console.error(
    'Could not restore demo documents:',
    error instanceof Error ? error.message : error,
  );
});
