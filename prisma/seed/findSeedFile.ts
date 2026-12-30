/**
 * ============================================================
 * FILE: prisma/seed/findSeedFile.ts
 * PURPOSE: Works out the exact bytes of a demo document from what the database remembers about it.
 * USED BY: prisma/restoreDemoFiles.ts (and its test).
 * HOW IT WORKS (plain English): a demo document's stored name is a fingerprint of its contents,
 *   and its contents come only from three things: the checklist item's name (or "Supporting
 *   photo"), the claim's reference number (or "DRAFT-n" for a draft) and its running number on
 *   that claim. We try the few possible combinations, rebuild the file each time, and keep the
 *   one whose fingerprint matches the stored name. A real upload made by a person never
 *   matches (its name is random), so it is never "recreated".
 * RELATED REQUIREMENT: Deployment for review (free hosting loses its files on every restart);
 *   Section 10 (synthetic data only)
 * ============================================================
 */

import { makeSyntheticFile, type SeedFile } from './syntheticFiles';

// ------------------------------------------------------------
// SECTION 1: The search
// ------------------------------------------------------------
/** The most documents one submitted claim has in the demo data (with room to spare). */
const MAX_SEQUENCE = 20;
/** A demo draft holds at most one document (its first), so a few numbers are plenty. */
const MAX_DRAFT_SEQUENCE = 3;
/** The demo plan has fewer than 100 rows; drafts are labelled DRAFT-<row number>. */
const MAX_DRAFT_ROW = 120;

/** Takes what the database holds about a document; returns its bytes, or null if it is not a demo file. */
export function findSeedFile(input: {
  storedName: string;
  /** Name of the checklist item the document was filed under, if any. */
  requiredName: string | null;
  /** The claim's reference number, or null for a draft. */
  reference: string | null;
}): SeedFile | null {
  const titles = [...new Set([input.requiredName, 'Supporting photo'])].filter(
    (title): title is string => title !== null,
  );
  const labels = input.reference
    ? [input.reference]
    : Array.from({ length: MAX_DRAFT_ROW }, (_, i) => `DRAFT-${i + 1}`);
  const maxSequence = input.reference ? MAX_SEQUENCE : MAX_DRAFT_SEQUENCE;

  for (const claimLabel of labels) {
    for (const title of titles) {
      for (let sequence = 1; sequence <= maxSequence; sequence++) {
        const file = makeSyntheticFile({ title, claimLabel, sequence });
        if (file.storedName === input.storedName) {
          return { storedName: file.storedName, buffer: file.buffer };
        }
      }
    }
  }
  return null;
}
