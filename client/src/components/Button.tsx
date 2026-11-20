/**
 * ============================================================
 * FILE: client/src/components/Button.tsx
 * PURPOSE: The one button used everywhere, in five styles and two sizes.
 * USED BY: every page and component that has a clickable action.
 * HOW IT WORKS (plain English): 1) "variant" picks the look (primary, accent,
 *   secondary, ghost, danger) 2) hover and pressed darken or tint through an
 *   overlay that fades in 3) "loading" shows a spinner and blocks double-clicks
 *   4) at least 44px tall so it is easy to tap on a phone.
 * RELATED REQUIREMENT: Section 6.1 design system; Section 6.4 touch targets
 * ============================================================
 */

import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Styles
// What it does: the class lists for each variant and size.
// Why: "after:" is an overlay layer; its opacity rises on hover/press for feedback.
// ------------------------------------------------------------
type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

const BASE =
  'relative inline-flex select-none items-center justify-center overflow-hidden whitespace-nowrap rounded-full font-semibold ' +
  'transition-transform duration-150 enabled:active:scale-[0.98] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'after:absolute after:inset-0 after:opacity-0 after:transition-opacity after:duration-150';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand-solid text-on-primary shadow-raised after:bg-primary-900 enabled:hover:after:opacity-25 enabled:active:after:opacity-40',
  accent:
    'bg-accent-500 text-on-accent shadow-raised after:bg-primary-900 enabled:hover:after:opacity-25 enabled:active:after:opacity-40',
  secondary:
    'border border-edge bg-card text-ink shadow-rest after:bg-ink enabled:hover:after:opacity-[0.06] enabled:active:after:opacity-10',
  ghost:
    'text-ink after:bg-ink enabled:hover:after:opacity-[0.07] enabled:active:after:opacity-[0.12]',
  danger:
    'bg-danger-solid text-on-primary shadow-raised after:bg-primary-900 enabled:hover:after:opacity-25 enabled:active:after:opacity-40',
};

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-5 text-base',
  lg: 'min-h-12 px-7 text-base',
};

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: Variant;
  size?: Size;
  /** Shows a spinner and ignores clicks while something is being saved. */
  loading?: boolean;
  /** Optional icon shown before the text. */
  icon?: IconName;
}

/** A button. Defaults to type="button" so it never submits a form by accident. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center gap-2">
        {loading ? (
          <Icon name="spinner" className="animate-spin" />
        ) : icon ? (
          <Icon name={icon} />
        ) : null}
        {children}
      </span>
    </button>
  );
}
