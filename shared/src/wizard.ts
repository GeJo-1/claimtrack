/**
 * ============================================================
 * FILE: shared/src/wizard.ts
 * PURPOSE: The steps of the claim submission wizard, in order.
 * USED BY: the wizard screens (progress bar) and the server (step numbers).
 * HOW IT WORKS (plain English): a claim's "wizardStep" is the FURTHEST step whose answers are
 *   saved. 1 means the type is chosen; 2 means "when and where" is saved; 3 means "what happened"
 *   is saved. Step 4 (review and submit) is never "saved": submitting makes the claim real.
 * RELATED REQUIREMENT: Section 5.3 (step-by-step claim submission wizard)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The steps
// ------------------------------------------------------------
export const WIZARD_STEPS = [
  { step: 1, key: 'type', label: 'Claim type' },
  { step: 2, key: 'incident', label: 'When and where' },
  { step: 3, key: 'details', label: 'What happened' },
  { step: 4, key: 'review', label: 'Review and submit' },
] as const;

/** The last step whose answers are saved on the draft. */
export const LAST_SAVED_STEP = 3;

// ------------------------------------------------------------
// SECTION: Limits on unfinished claims
// ------------------------------------------------------------
/** The most unfinished (draft) claims one customer may hold at the same time. */
export const MAX_OPEN_DRAFTS = 5;
