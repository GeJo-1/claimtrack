/**
 * ============================================================
 * FILE: client/src/components/Checkbox.tsx
 * PURPOSE: A tick-box with its label and error message built in.
 * USED BY: the claim review step (privacy notice and "this is true"); later admin forms.
 * HOW IT WORKS (plain English): 1) the whole label is clickable, which makes a big touch
 *   target 2) the box is a real checkbox drawn in our own style (pressed-in when empty, a lit
 *   teal key with a tick when ticked), so keyboards and screen readers still work 3) an error
 *   appears under it, is announced, and turns the box's state "invalid" for assistive tech.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Act 843 (clear, explicit consent)
 * ============================================================
 */

import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface CheckboxProps extends Omit<ComponentPropsWithRef<'input'>, 'type'> {
  label: ReactNode;
  error?: string | undefined;
}

/** A labelled checkbox. Pass checked and onChange like any input. */
export function Checkbox({ label, error, id, className, ...rest }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;

  return (
    <div className={className}>
      <label htmlFor={inputId} className="flex cursor-pointer items-start gap-3">
        <input
          id={inputId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="ct-check mt-0.5 size-6 shrink-0"
          {...rest}
        />
        <span>{label}</span>
      </label>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger"
        >
          <Icon name="warning" size={18} weight="duotone" className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
