/**
 * ============================================================
 * FILE: server/src/staff/checklist.ts
 * PURPOSE: Works out which required documents a claim has, and how complete it is.
 * USED BY: the claim workspace route (server/src/routes/staff.ts) and its tests.
 * HOW IT WORKS (plain English): 1) every claim type has a list of documents the insurer needs
 *   2) for each item we count the files the customer uploaded against it 3) "completeness" is the
 *   share of REQUIRED items that have at least one file. Optional items are listed but do not
 *   change the score. A claim type with no required items counts as 100% complete.
 *   The score only helps the officer; it never blocks or decides anything.
 * RELATED REQUIREMENT: Section 5.3 (completeness checklist and score in the claim workspace)
 * ============================================================
 */

export type RequiredItem = {
  id: string;
  name: string;
  description: string | null;
  isRequired: boolean;
};

export type ChecklistItem = RequiredItem & { fileCount: number };

export type Completeness = { required: number; received: number; percent: number };

/** Takes the claim type's required items (already in display order) and the claim's files. */
export function buildChecklist(
  items: RequiredItem[],
  documents: { requiredDocumentId: string | null }[],
): { items: ChecklistItem[]; completeness: Completeness } {
  const counts = new Map<string, number>();
  for (const doc of documents) {
    if (doc.requiredDocumentId)
      counts.set(doc.requiredDocumentId, (counts.get(doc.requiredDocumentId) ?? 0) + 1);
  }

  const checklist = items.map((item) => ({ ...item, fileCount: counts.get(item.id) ?? 0 }));
  const required = checklist.filter((item) => item.isRequired);
  const received = required.filter((item) => item.fileCount > 0).length;
  const percent = required.length === 0 ? 100 : Math.round((received / required.length) * 100);

  return { items: checklist, completeness: { required: required.length, received, percent } };
}
