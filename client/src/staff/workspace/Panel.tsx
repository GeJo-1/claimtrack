/**
 * ============================================================
 * FILE: client/src/staff/workspace/Panel.tsx
 * PURPOSE: The framed section used for every block of the claim workspace.
 * USED BY: all the workspace panels.
 * HOW IT WORKS (plain English): a raised card with a small label, a heading and the content. The
 *   heading is linked to the section so screen readers can jump between sections.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace); Goal 2 (accessibility)
 * ============================================================
 */

import type { ReactNode } from 'react';
import { Card } from '@/components/Card';
import { cn } from '@/lib/cn';

interface PanelProps {
  /** A short unique name for this panel, used to link the heading to the section. */
  id: string;
  title: string;
  /** Small label above the heading, such as "Claim". */
  eyebrow?: string | undefined;
  /** Something on the right of the heading, such as a count. */
  aside?: ReactNode;
  className?: string | undefined;
  children: ReactNode;
}

export function Panel({ id, title, eyebrow, aside, className, children }: PanelProps) {
  return (
    <section aria-labelledby={`${id}-title`} className={cn('min-w-0', className)}>
      <Card>
        <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2 id={`${id}-title`} className="text-h3">
              {title}
            </h2>
          </div>
          {aside}
        </header>
        {children}
      </Card>
    </section>
  );
}
