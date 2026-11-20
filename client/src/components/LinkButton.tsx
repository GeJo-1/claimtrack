/**
 * ============================================================
 * FILE: client/src/components/LinkButton.tsx
 * PURPOSE: A link that looks like a button.
 * USED BY: the landing page and later any "go to this page" action.
 * HOW IT WORKS (plain English): same look as <Button>, but it is a real link underneath, so it
 *   can be opened in a new tab, shared, and read correctly by screen readers ("link", not
 *   "button"). Use <Button> for actions (save, submit) and <LinkButton> for going somewhere.
 * RELATED REQUIREMENT: Section 6.1 design system; Goal 2 (accessibility)
 * ============================================================
 */

import { Link, type LinkProps } from 'react-router';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Styles (the same recipe as Button, so they match)
// ------------------------------------------------------------
type Variant = 'primary' | 'accent' | 'secondary';
type Size = 'md' | 'lg';

const BASE =
  'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden whitespace-nowrap rounded-full font-semibold ' +
  'transition-transform duration-150 active:scale-[0.98] ' +
  'after:absolute after:inset-0 after:opacity-0 after:transition-opacity after:duration-150';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand-solid text-on-primary shadow-raised after:bg-primary-900 hover:after:opacity-25 active:after:opacity-40',
  accent:
    'bg-accent-500 text-on-accent shadow-raised after:bg-primary-900 hover:after:opacity-25 active:after:opacity-40',
  secondary:
    'border border-edge bg-card text-ink shadow-rest after:bg-ink hover:after:opacity-[0.06] active:after:opacity-10',
};

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-4 text-base sm:px-5',
  lg: 'min-h-12 px-6 text-base sm:px-7',
};

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface LinkButtonProps extends LinkProps {
  variant?: Variant;
  size?: Size;
  /** Optional icon shown before the text. */
  icon?: IconName;
}

/** A link styled as a button. Pass "to" like any router link. */
export function LinkButton({
  variant = 'primary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...rest}>
      <span className="relative z-10 inline-flex items-center gap-2">
        {icon ? <Icon name={icon} /> : null}
        {children}
      </span>
    </Link>
  );
}
