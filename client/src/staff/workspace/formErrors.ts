/**
 * ============================================================
 * FILE: client/src/staff/workspace/formErrors.ts
 * PURPOSE: Turns "what was wrong" (from the shared rules, or from the server) into one message per field.
 * USED BY: the request-information, recommend-decision and resolve-decision pop-ups.
 * HOW IT WORKS (plain English): the shared rules and the server both list problems with the name of the
 *   field they belong to. These helpers keep the first problem per field, so each form can show it
 *   right under the right box.
 * RELATED REQUIREMENT: Section 6.1 (every error explained next to its field)
 * ============================================================
 */

import { ApiError } from '@/lib/api';

/** One message per field name. */
export type FormErrors = Record<string, string>;

/** From the problems a shared (Zod) rule found. */
export function errorsFromIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): FormErrors {
  const errors: FormErrors = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? 'form');
    if (errors[field] === undefined) errors[field] = issue.message;
  }
  return errors;
}

/** From a failed request: the server's per-field messages, if it sent any. */
export function errorsFromApi(error: unknown): FormErrors {
  const errors: FormErrors = {};
  if (!(error instanceof ApiError)) return errors;
  for (const [field, messages] of Object.entries(error.fieldErrors ?? {})) {
    const first = messages[0];
    if (first !== undefined) errors[field] = first;
  }
  return errors;
}
