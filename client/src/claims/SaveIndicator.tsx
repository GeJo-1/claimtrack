/**
 * ============================================================
 * FILE: client/src/claims/SaveIndicator.tsx
 * PURPOSE: One calm line that says whether the person's answers are saved.
 * USED BY: the wizard steps (through StepFooter).
 * HOW IT WORKING (plain English): chooses the message from the state of auto-save: saving,
 *   a problem, waiting to save, "answer everything to save", or all saved. Screen readers hear
 *   changes politely. The icon and the words both carry the meaning.
 * RELATED REQUIREMENT: Section 6.1 (clear feedback); Goal 2 (accessibility)
 * ============================================================
 */

import { Icon, type IconName } from '@/components/Icon';
import { cn } from '@/lib/cn';

interface SaveIndicatorProps {
  busy: boolean;
  dirty: boolean;
  ready: boolean;
  problem: string | null;
}

/** Draws the save status line. */
export function SaveIndicator({ busy, dirty, ready, problem }: SaveIndicatorProps) {
  let icon: IconName = 'check';
  let text = 'All changes saved.';
  let tone = 'text-ink/70';

  if (busy) {
    icon = 'spinner';
    text = 'Saving…';
  } else if (problem) {
    icon = 'warning';
    text = `${problem} We will try again when you continue.`;
    tone = 'text-danger';
  } else if (dirty && ready) {
    icon = 'clock';
    text = 'Saving in a moment…';
  } else if (dirty) {
    icon = 'pencil';
    text = 'Your answers save by themselves once every question on this page is answered.';
  }

  return (
    <p role="status" className={cn('flex items-start gap-2 text-sm font-medium', tone)}>
      <Icon
        name={icon}
        size={18}
        weight="duotone"
        className={cn('mt-0.5 shrink-0', busy && 'animate-spin')}
      />
      {text}
    </p>
  );
}
