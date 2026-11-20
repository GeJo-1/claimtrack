/**
 * ============================================================
 * FILE: client/src/lib/forms.ts
 * PURPOSE: Two small helpers shared by every form.
 * USED BY: the login and register pages (and later the claim wizard).
 * HOW IT WORKS (plain English): "firstError" picks the first message for a field.
 *   "focusFirstInvalid" moves the keyboard cursor to the first field that has an error,
 *   so a person using a keyboard or screen reader lands right on the problem.
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 6.4 (forms)
 * ============================================================
 */

import type { FieldErrors } from '@claimtrack/shared';

/** Takes the field errors and a field name; returns its first message, if any. */
export function firstError(errors: FieldErrors, name: string): string | undefined {
  const messages = errors[name];
  return Array.isArray(messages) ? messages[0] : undefined;
}

/** After the screen has updated, moves focus to the first field marked invalid. */
export function focusFirstInvalid(): void {
  window.requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
