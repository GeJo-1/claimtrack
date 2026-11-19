/**
 * ============================================================
 * FILE: shared/src/schemas/claimWizard.ts
 * PURPOSE: The rules for every answer in the claim wizard, written once with Zod.
 * USED BY: the claim routes (server, to reject bad answers) and the wizard (website, to guide people).
 * HOW IT WORKS (plain English): 1) one schema per wizard step 2) each also cleans input: trims
 *   spaces, upper-cases policy numbers, writes number plates in one standard form 3) "what is
 *   still missing before this claim can be submitted?" is answered by one function, so the
 *   website's Submit button and the server's check can never disagree.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard); Section 5.1 (validate all input)
 * ============================================================
 */

import { z } from 'zod';
import { CLAIM_TYPE_CODES, requiresVehicle, type ClaimTypeCode } from '../claimTypes';

// ------------------------------------------------------------
// SECTION 1: Step 1, the claim type
// ------------------------------------------------------------
export const startClaimSchema = z.object({
  claimType: z.enum(CLAIM_TYPE_CODES, { message: 'Choose a type of claim.' }),
});
export type StartClaimInput = z.output<typeof startClaimSchema>;

// ------------------------------------------------------------
// SECTION 2: Helpers for the answers
// ------------------------------------------------------------
/** An incident older than this is not accepted online (an assumption: insurers set their own windows). */
export const INCIDENT_MAX_AGE_DAYS = 365;

/**
 * Checks an incident date written as year-month-day. Returns a problem message, or null if it is fine.
 * "now" can be passed in so tests can use a fixed date.
 */
export function checkIncidentDate(value: string, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return 'Enter the date as year-month-day, like 2026-11-18.';

  const [, y = '', m = '', d = ''] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  const isRealDate =
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d);
  if (!isRealDate) return 'That date does not exist.';

  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (date.getTime() > today) return 'The incident date cannot be in the future.';
  if (today - date.getTime() > INCIDENT_MAX_AGE_DAYS * 86_400_000) {
    return `The incident is more than ${INCIDENT_MAX_AGE_DAYS} days old. Please contact your insurer directly.`;
  }
  return null;
}

/**
 * Writes a Ghana number plate in the standard form "GR 4821-24".
 * Accepts spaces, hyphens or neither. Returns null if it does not look like a plate.
 */
export function normalisePlate(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[\s-]/g, '');
  const match = /^([A-Z]{2})(\d{3,6})$/.exec(compact);
  if (!match) return null;
  const [, letters = '', digits = ''] = match;
  return `${letters} ${digits.slice(0, -2)}-${digits.slice(-2)}`;
}

// ------------------------------------------------------------
// SECTION 3: Step 2, when and where
// ------------------------------------------------------------
export const incidentStepSchema = z.object({
  policyNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9/-]{4,23}$/,
      'Enter your policy number (5 to 24 letters, numbers, / or -).',
    ),
  incidentDate: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const problem = checkIncidentDate(value);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
  incidentLocation: z
    .string()
    .trim()
    .min(3, 'Tell us where it happened (at least 3 characters).')
    .max(120, 'Use no more than 120 characters.'),
});
export type IncidentStepInput = z.output<typeof incidentStepSchema>;

// ------------------------------------------------------------
// SECTION 4: Step 3, what happened
// What it does: a function, because the vehicle rule depends on the claim type.
// Why: motor claims must give a registration; other claims never store one.
// ------------------------------------------------------------
export const MAX_LOSS_GHS = 10_000_000;

const lossSchema = z
  .number({ message: 'Enter the estimated loss as a number.' })
  .positive('The estimated loss must be more than zero.')
  .max(MAX_LOSS_GHS, 'That amount is too large to enter online.')
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
    'Use at most two decimal places.',
  );

/** Takes a claim type code; returns the schema for the "what happened" step of that type. */
export function detailsStepSchemaFor(code: ClaimTypeCode) {
  return z
    .object({
      incidentDescription: z
        .string()
        .trim()
        .min(20, 'Please describe what happened in at least 20 characters.')
        .max(2000, 'Use no more than 2000 characters.'),
      estimatedLossGhs: lossSchema,
      vehicleRegistration: z.string().trim().max(20, 'That registration is too long.').optional(),
    })
    .transform((data, ctx) => {
      if (!requiresVehicle(code)) return { ...data, vehicleRegistration: null };

      const plate = normalisePlate(data.vehicleRegistration ?? '');
      if (!plate) {
        ctx.addIssue({
          code: 'custom',
          message: 'Enter the vehicle registration number, like GR 4821-24.',
          path: ['vehicleRegistration'],
        });
        return z.NEVER;
      }
      return { ...data, vehicleRegistration: plate };
    });
}

// ------------------------------------------------------------
// SECTION 5: Step 4, review and submit
// ------------------------------------------------------------
export const submitClaimSchema = z.object({
  acceptPrivacyNotice: z
    .boolean()
    .refine((value) => value === true, 'You must accept the privacy notice to submit your claim.'),
  confirmTruthful: z
    .boolean()
    .refine((value) => value === true, 'Please confirm that the information you gave is true.'),
});
export type SubmitClaimInput = z.output<typeof submitClaimSchema>;

// ------------------------------------------------------------
// SECTION 6: What is still missing?
// What it does: lists the answers a draft still lacks before it can be submitted.
// Why: one function for the website's Submit button and for the server's final check.
// ------------------------------------------------------------
export type DraftFields = {
  policyNumber?: unknown;
  incidentDate?: unknown;
  incidentLocation?: unknown;
  incidentDescription?: unknown;
  vehicleRegistration?: unknown;
  estimatedLossGhs?: unknown;
};

export type MissingField = keyof DraftFields;

const isBlank = (value: unknown): boolean => value === null || value === undefined || value === '';

/** Takes a claim type and a draft's saved answers; returns the names of the answers still missing. */
export function missingForSubmission(code: ClaimTypeCode, draft: DraftFields): MissingField[] {
  const required: MissingField[] = [
    'policyNumber',
    'incidentDate',
    'incidentLocation',
    'incidentDescription',
    'estimatedLossGhs',
  ];
  if (requiresVehicle(code)) required.push('vehicleRegistration');
  return required.filter((field) => isBlank(draft[field]));
}
