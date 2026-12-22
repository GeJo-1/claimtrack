/**
 * ============================================================
 * FILE: client/src/components/LinkButton.tsx
 * PURPOSE: A link that looks like a button.
 * USED BY: the landing page, the staff queue ("Open") and any "go to this page" action.
 * HOW IT WORKS (plain English): same look as <Button> (the same "ct-btn" key styling), but it is a
 *   real link underneath, so it can be opened in a new tab, shared, and read correctly by screen
 *   readers ("link", not "button"). Use <Button> for actions (save, submit) and <LinkButton> for
 *   going somewhere.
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
  'ct-btn inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold';

const VARIANTS: Record<Variant, string> = {
  primary: 'ct-btn--primary',
  accent: 'ct-btn--accent',
  secondary: 'ct-btn--secondary',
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
