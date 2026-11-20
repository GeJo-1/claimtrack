/**
 * ============================================================
 * FILE: client/src/components/Textarea.tsx
 * PURPOSE: A multi-line text field with its label, hint, error and character counter.
 * USED BY: the claim wizard ("what happened"); later notes and information requests.
 * HOW IT WORKING (plain English): the same look and accessibility as <Input>: a visible
 *   label linked to the field, a hint, an error that screen readers announce, and 16px text so
 *   phones do not zoom. If you give it a "limit", a live "123 / 2000" counter appears and turns
 *   red when the limit is passed (the field itself does not cut text off silently).
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.4 mobile forms
 * ============================================================
 */

import { useId, type ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface TextareaProps extends ComponentPropsWithRef<'textarea'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** The most characters allowed. Shows a counter; the form's rules do the real checking. */
  limit?: number | undefined;
}

/** A labelled textarea. Pass the usual textarea props (value, onChange, rows...). */
export function Textarea({ label, hint, error, limit, id, className, ...rest }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  const length = typeof rest.value === 'string' ? rest.value.length : 0;
  const over = limit !== undefined && length > limit;

  return (
    <div className={className}>
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-36 w-full rounded-card border bg-card px-4 py-3 text-base text-ink placeholder:text-ink/60',
          'disabled:cursor-not-allowed disabled:opacity-60',
          error ? 'border-danger' : 'border-edge',
        )}
        {...rest}
      />
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {error ? (
            <p
              id={errorId}
              role="alert"
              className="flex items-start gap-1.5 text-sm font-medium text-danger"
            >
              <Icon name="warning" size={18} weight="duotone" className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : hint ? (
            <p id={hintId} className="text-sm text-ink/70">
              {hint}
            </p>
          ) : null}
        </div>
        {limit !== undefined ? (
          <p
            className={cn(
              'tabular shrink-0 text-sm',
              over ? 'font-semibold text-danger' : 'text-ink/70',
            )}
          >
            {length} / {limit}
          </p>
        ) : null}
      </div>
    </div>
  );
}
