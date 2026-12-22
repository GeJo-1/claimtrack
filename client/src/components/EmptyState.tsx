/**
 * ============================================================
 * FILE: client/src/components/EmptyState.tsx
 * PURPOSE: A friendly message for a list or page that has nothing in it yet.
 * USED BY: empty claim lists, empty queues, no notifications, no search results.
 * HOW IT WORKS (plain English): 1) a large duotone icon on a raised round badge with a
 *   glowing amber dot (a nod to the logo) 2) a short title and one helpful sentence
 *   3) an optional button that tells the user what to do next.
 * RELATED REQUIREMENT: Section 6.0: branded empty states; Section 6.1 EmptyState
 * ============================================================
 */

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface EmptyStateProps {
  icon: IconName;
  title: string;
  description: string;
  /** Usually a <Button> that starts the next step. */
  action?: ReactNode;
  className?: string;
}

/** Draws the empty state. */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-hero border border-dashed border-edge/40 bg-card/60 px-6 py-10 text-center shadow-rest',
        className,
      )}
    >
      <div className="ct-medal relative mb-5 grid size-20 place-items-center rounded-full text-brand">
        <Icon name={icon} size={40} weight="duotone" accent />
        <span
          aria-hidden="true"
          className="absolute right-1 top-1 size-3 rounded-full bg-accent-500 shadow-[0_0_10px_var(--brand-accent-500)]"
        />
      </div>
      <h3 className="text-h3">{title}</h3>
      <p className="mt-2 max-w-sm text-ink/70">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
