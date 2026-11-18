/**
 * ============================================================
 * FILE: client/src/components/IconButton.tsx
 * PURPOSE: A round button that shows only an icon (close, show password, etc.).
 * USED BY: Modal, Toast, password fields and toolbars.
 * HOW IT WORKS (plain English): 1) 44x44px so it is easy to tap 2) a required
 *   "label" is spoken by screen readers and shown as a hover tooltip, because
 *   an icon alone does not tell everyone what the button does.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.4 touch targets
 * ============================================================
 */

import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface IconButtonProps extends ComponentPropsWithRef<'button'> {
  icon: IconName;
  /** What the button does, in words. Required for accessibility. */
  label: string;
}

/** An icon-only button. */
export function IconButton({ icon, label, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-full text-ink',
        'enabled:hover:bg-ink/10 enabled:active:bg-ink/15 disabled:opacity-50',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}
