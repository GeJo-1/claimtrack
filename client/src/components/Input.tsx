/**
 * ============================================================
 * FILE: client/src/components/Input.tsx
 * PURPOSE: A text field with its label, hint and error message built in.
 * USED BY: login, register, the claim wizard, profile and admin forms.
 * HOW IT WORKS (plain English): 1) the label is always visible and linked to
 *   the field 2) a hint explains what to type 3) an error replaces the hint,
 *   turns the border red, and is announced by screen readers
 *   4) 16px text and 48px height stop iPhones zooming in on focus.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.4 mobile forms
 * ============================================================
 */

import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface InputProps extends ComponentPropsWithRef<'input'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** Something placed inside the right edge, such as a show/hide-password button. */
  trailing?: ReactNode;
}

/** A labelled input. Pass any normal input props (type, value, onChange, inputMode...). */
export function Input({ label, hint, error, trailing, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  // Tells screen readers which messages belong to this field
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-12 w-full rounded-card border bg-card px-4 text-base text-ink placeholder:text-ink/60',
            'disabled:cursor-not-allowed disabled:opacity-60',
            error ? 'border-danger' : 'border-edge',
            trailing ? 'pr-14' : undefined,
          )}
          {...rest}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
        ) : null}
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger"
        >
          <Icon name="warning" size={18} weight="duotone" className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-sm text-ink/70">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
