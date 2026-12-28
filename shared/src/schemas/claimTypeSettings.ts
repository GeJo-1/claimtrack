/**
 * ============================================================
 * FILE: shared/src/schemas/claimTypeSettings.ts
 * PURPOSE: The rules and shapes for the administrator's "Claim types" page: editing a type's name and
 *   description, and adding, editing, reordering and removing the documents on its checklist.
 * USED BY: the server (to reject bad requests and build replies) and the Claim types page.
 * HOW IT WORKS (plain English): 1) a claim type's CODE (for example FIRE_PROPERTY) never changes and cannot be
 *   created or deleted here, because the claim wizard and the demo data depend on it; only the words people read
 *   (name, description) and the checklist can be edited 2) a checklist item has a name, an optional hint and a
 *   "required" switch; names must be different within one type 3) a type holds at most MAX_CHECKLIST_ITEMS items
 *   4) the reply shape carries, for each item, how many files customers have already uploaded against it, so the
 *   screen can explain why an item cannot be removed.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist); Section 5.2 (administration)
 * ============================================================
 */

import { z } from 'zod';

// ------------------------------------------------------------
// SECTION 1: Limits
// ------------------------------------------------------------
export const MAX_CHECKLIST_ITEMS = 20;
export const NAME_MAX = 80;
export const DESCRIPTION_MAX = 200;

/** Text from a box: trimmed, and an empty box means "nothing" (null). */
const optionalText = z.preprocess(
  (value) => (typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value),
  z.string().max(DESCRIPTION_MAX, `Use at most ${DESCRIPTION_MAX} characters.`).nullable(),
);

const nameField = z
  .string({ message: 'Enter a name.' })
  .trim()
  .min(2, 'Enter at least 2 characters.')
  .max(NAME_MAX, `Use at most ${NAME_MAX} characters.`);

// ------------------------------------------------------------
// SECTION 2: What can be sent
// ------------------------------------------------------------
export const claimTypeDetailsSchema = z.object({
  name: nameField,
  description: optionalText,
});
export type ClaimTypeDetailsInput = z.infer<typeof claimTypeDetailsSchema>;

export const checklistItemSchema = z.object({
  name: nameField,
  description: optionalText,
  isRequired: z.boolean({ message: 'Choose required or optional.' }),
});
export type ChecklistItemInput = z.infer<typeof checklistItemSchema>;

/** The new order of a type's checklist: every item id of that type, exactly once. */
export const checklistOrderSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(MAX_CHECKLIST_ITEMS),
});
export type ChecklistOrderInput = z.infer<typeof checklistOrderSchema>;

export const claimTypeParamsSchema = z.object({ id: z.string().min(1).max(64) });
export const checklistItemParamsSchema = z.object({
  id: z.string().min(1).max(64),
  documentId: z.string().min(1).max(64),
});

// ------------------------------------------------------------
// SECTION 3: What the page receives
// ------------------------------------------------------------
export type ChecklistItemRow = {
  id: string;
  name: string;
  description: string | null;
  isRequired: boolean;
  /** How many files customers have uploaded against this item. An item with files cannot be removed. */
  fileCount: number;
};

export type ClaimTypeSettingsRow = {
  id: string;
  /** Fixed. Never changes. */
  code: string;
  name: string;
  description: string | null;
  icon: string;
  isActive: boolean;
  /** How many claims (including unfinished drafts) already use this type. */
  claimCount: number;
  checklist: ChecklistItemRow[];
};

export type ClaimTypeSettingsResponse = { claimTypes: ClaimTypeSettingsRow[] };
export type ClaimTypeSettingsOne = { claimType: ClaimTypeSettingsRow };
