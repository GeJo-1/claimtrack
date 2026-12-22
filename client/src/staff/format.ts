/**
 * ============================================================
 * FILE: client/src/staff/format.ts
 * PURPOSE: Small wording helpers for the staff screens.
 * USED BY: the staff queue, the work dashboard and the claim workspace.
 * HOW IT WORKS (plain English): turns people and ages into the short text staff read in a table.
 * RELATED REQUIREMENT: Section 5.3 (staff queue)
 * ============================================================
 */

/** "Kofi Asante" from a person's first and last name. */
export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

/** "Today", "1 day" or "12 days" for a claim's age; a dash when it was never submitted. */
export function ageLabel(ageDays: number | null): string {
  if (ageDays === null) return '-';
  if (ageDays <= 0) return 'Today';
  return ageDays === 1 ? '1 day' : `${ageDays} days`;
}
