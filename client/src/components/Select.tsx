/**
 * ============================================================
 * FILE: client/src/components/Select.tsx
 * PURPOSE: A drop-down list with its label, hint and error message built in.
 * USED BY: the staff queue filters (status, type, assigned to, priority, age, sort).
 * HOW IT WORKS (plain English): 1) the label is always visible and linked to the list 2) the
 *   choices are ordinary <option> elements placed inside 3) it looks like the text fields
 *   (same height, border and 16px text, which stops iPhones zooming in) 4) a native list is used
 *   on purpose: it works with every keyboard, screen reader and phone without extra code.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.4 mobile forms
 * ============================================================
 */

import { useId, type ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface SelectProps extends ComponentPropsWithRef<'select'> {
  label: string;
  hint?: string | undefined;
}

export function Select({ label, hint, id, className, children, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = `${selectId}-hint`;

  return (
    <div className={className}>
      <label htmlFor={selectId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <select
        id={selectId}
        aria-describedby={hint ? hintId : undefined}
        className={cn(
          'min-h-12 w-full rounded-card border border-edge bg-card px-3 text-base text-ink',
          'disabled:cursor-not-allowed disabled:opacity-60',
        )}
        {...rest}
      >
        {children}
      </select>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-sm text-ink/70">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
