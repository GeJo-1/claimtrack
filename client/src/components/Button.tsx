/**
 * ============================================================
 * FILE: client/src/components/Button.tsx
 * PURPOSE: The one button used everywhere, in five styles and two sizes.
 * USED BY: every page and component that has a clickable action.
 * HOW IT WORKS (plain English): 1) "variant" picks the look (primary, accent,
 *   secondary, ghost, danger) 2) the button is drawn like a physical key: a bright top rim, a soft
 *   sheen and a visible lower edge 3) on hover it lifts, and when pressed it sinks onto its edge
 *   (all of this is in the "ct-btn" styles in index.css) 4) "loading" shows a spinner and blocks
 *   double-clicks 5) at least 44px tall so it is easy to tap on a phone.
 * RELATED REQUIREMENT: Section 6.1 design system; Section 6.4 touch targets
 * ============================================================
 */

import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Styles
// What it does: the class lists for each variant and size.
// Why: the real styling lives in index.css ("ct-btn" classes) so Button and LinkButton match.
// ------------------------------------------------------------
type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

const BASE =
  'ct-btn inline-flex select-none items-center justify-center whitespace-nowrap font-semibold';

const VARIANTS: Record<Variant, string> = {
  primary: 'ct-btn--primary',
  accent: 'ct-btn--accent',
  secondary: 'ct-btn--secondary',
  ghost: 'ct-btn--ghost',
  danger: 'ct-btn--danger',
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
