/**
 * ============================================================
 * FILE: client/src/staff/PriorityTag.tsx
 * PURPOSE: A small word showing how urgent a claim is.
 * USED BY: the staff queue and the work dashboard.
 * HOW IT WORKS (plain English): "High" is shown in a warning tint so it stands out; "Normal" and
 *   "Low" stay quiet. The meaning is always in the WORD, never in colour alone.
 * RELATED REQUIREMENT: Section 5.3 (priority); Goal 2 (accessibility)
 * ============================================================
 */

import { cn } from '@/lib/cn';
import { PRIORITY_LABELS } from './queueParams';
import type { ClaimPriority } from './types';

export function PriorityTag({ priority }: { priority: ClaimPriority }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold',
        priority === 'HIGH' ? 'bg-danger/10 text-danger' : 'bg-ink/10 text-ink',
        priority === 'LOW' ? 'font-medium text-ink/80' : undefined,
      )}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
