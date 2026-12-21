/**
 * ============================================================
 * FILE: shared/src/schemas/staffWork.ts
 * PURPOSE: The rules for what staff send when they work a claim: change its status, add an
 *   internal note, or ask the customer for more information.
 * USED BY: the staff routes (server) and the workspace screens (to show the same limits).
 * HOW IT WORKS (plain English): 1) a status change names the status to move to 2) a note is
 *   plain text, at most 2000 characters 3) a request for information needs a message, between 1 and
 *   10 items the customer should send, and an optional reply-by date written YYYY-MM-DD. The date
 *   must be today or later and no more than 60 days away; checkReplyByDate says what is wrong
 *   (the server uses it, because it depends on today's date).
 * RELATED REQUIREMENT: Section 5.3 (status control, internal notes, request information)
 * ============================================================
 */

import { z } from 'zod';
import { CLAIM_STATUSES } from '../claimStatus';

// ------------------------------------------------------------
// SECTION 1: Limits
// ------------------------------------------------------------
export const NOTE_MAX_LENGTH = 2000;
export const INFO_MESSAGE_MAX_LENGTH = 1000;
export const INFO_ITEMS_MAX = 10;
export const INFO_ITEM_MAX_LENGTH = 100;
export const INFO_REPLY_MAX_DAYS = 60;

// ------------------------------------------------------------
// SECTION 2: The schemas
// ------------------------------------------------------------
/** Change a claim's status. */
export const changeStatusSchema = z.object({
  toStatus: z.enum(CLAIM_STATUSES),
});
export type ChangeStatusInput = z.output<typeof changeStatusSchema>;

/** Add an internal note (never shown to the customer). */
export const addNoteSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Please write the note.')
    .max(NOTE_MAX_LENGTH, `Please keep the note under ${NOTE_MAX_LENGTH} characters.`),
});
export type AddNoteInput = z.output<typeof addNoteSchema>;

/** Ask the customer for more information. */
export const requestInformationSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Please explain what you need.')
    .max(
      INFO_MESSAGE_MAX_LENGTH,
      `Please keep the message under ${INFO_MESSAGE_MAX_LENGTH} characters.`,
    ),
  requestedItems: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'An item cannot be empty.')
        .max(INFO_ITEM_MAX_LENGTH, `Keep each item under ${INFO_ITEM_MAX_LENGTH} characters.`),
    )
    .min(1, 'Choose or type at least one item.')
    .max(INFO_ITEMS_MAX, `Please ask for at most ${INFO_ITEMS_MAX} items at a time.`),
  /** Written YYYY-MM-DD. */
  replyByDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
    .optional(),
});
export type RequestInformationInput = z.output<typeof requestInformationSchema>;

// ------------------------------------------------------------
// SECTION 3: The reply-by date
// ------------------------------------------------------------
/** Takes a YYYY-MM-DD date and "now"; returns what is wrong with it, or null if it is fine. */
export function checkReplyByDate(value: string, now: Date = new Date()): string | null {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    return 'Please choose a real date.';

  const today = now.toISOString().slice(0, 10);
  if (value < today) return 'The reply-by date cannot be in the past.';

  const last = new Date(`${today}T00:00:00.000Z`);
  last.setUTCDate(last.getUTCDate() + INFO_REPLY_MAX_DAYS);
  if (value > last.toISOString().slice(0, 10))
    return `Please choose a date within the next ${INFO_REPLY_MAX_DAYS} days.`;

  return null;
}
