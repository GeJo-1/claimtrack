/**
 * ============================================================
 * FILE: client/src/claims/ClaimTracker.tsx
 * PURPOSE: The brand "thread" through the five stages of a claim, showing where it is now.
 * USED BY: client/src/pages/ClaimDetailPage.tsx
 * HOW IT WORKS (plain English): five stops joined by a line. Finished stops are filled with
 *   a tick; the current stop has an amber bead; a stop waiting on the customer shows a chat
 *   mark; a declined stop shows a cross. Meaning is always carried by an icon AND hidden text for
 *   screen readers, never by colour alone. On a phone the thread runs downward; on wider
 *   screens it runs across.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 6.1 (status never by colour alone)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS, type ClaimStatus } from '@claimtrack/shared';
import { Icon, type IconName } from '@/components/Icon';
import { cn } from '@/lib/cn';
import { STAGES, stageStates, type StageState } from './statusJourney';

const LOOK: Record<StageState, { circle: string; icon: IconName | null; hidden: string }> = {
  done: {
    circle: 'bg-brand-solid text-on-primary shadow-raised',
    icon: 'check',
    hidden: 'Completed',
  },
  current: {
    circle:
      'border-2 border-brand bg-card shadow-[0_0_0_5px_color-mix(in_srgb,var(--brand-accent-500)_28%,transparent)]',
    icon: null,
    hidden: 'Current stage',
  },
  paused: {
    circle: 'border-2 border-accent-500 bg-accent-500/20 text-ink',
    icon: 'chat',
    hidden: 'Waiting for you',
  },
  declined: {
    circle: 'border-2 border-status-declined bg-status-declined/15 text-status-declined',
    icon: 'close',
    hidden: 'Declined',
  },
  upcoming: {
    circle: 'border border-edge bg-card text-ink/60',
    icon: null,
    hidden: 'Not reached yet',
  },
  skipped: {
    circle: 'border border-dashed border-edge bg-card text-ink/60',
    icon: null,
    hidden: 'Not needed',
  },
};

interface ClaimTrackerProps {
  status: ClaimStatus;
  /** Every status the claim has been through (from its timeline); lets a closed claim be read correctly. */
  visited?: readonly ClaimStatus[];
}

/** Draws the tracker. */
export function ClaimTracker({ status, visited = [] }: ClaimTrackerProps) {
  const states = stageStates(status, visited);

  return (
    <ol aria-label="Claim progress" className="flex flex-col md:flex-row">
      {STAGES.map((stage, index) => {
        const state = states[index] ?? 'upcoming';
        const look = LOOK[state];
        const isLast = index === STAGES.length - 1;
        const here = state === 'current' || state === 'paused' || state === 'declined';
        const statusLabel = CLAIM_STATUS_LABELS[status];

        return (
          <li
            key={stage.key}
            aria-current={state === 'current' || state === 'paused' ? 'step' : undefined}
            className="relative flex gap-3 pb-6 last:pb-0 md:flex-1 md:flex-col md:gap-2 md:pb-0"
          >
            {isLast ? null : (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute left-4.25 top-9 h-[calc(100%-2.25rem)] w-0.5',
                  'md:left-11 md:top-4.25 md:h-0.5 md:w-[calc(100%-3.25rem)]',
                  state === 'done'
                    ? 'bg-brand-solid shadow-[0_0_8px_var(--brand-primary-500)]'
                    : 'bg-ink/15',
                )}
              />
            )}

            <span
              className={cn(
                'relative z-10 grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold',
                look.circle,
              )}
            >
              {look.icon ? (
                <Icon name={look.icon} size={18} weight="regular" />
              ) : state === 'current' ? (
                <span className="size-3 rounded-full bg-accent-500 shadow-[0_0_10px_var(--brand-accent-500)]" />
              ) : (
                index + 1
              )}
            </span>

            <span className="min-w-0 pt-1 md:pt-0">
              <span className="sr-only">{look.hidden}: </span>
              <span className="block font-semibold">{stage.label}</span>
              {here && statusLabel !== stage.label ? (
                <span className="block text-sm text-ink/70">{statusLabel}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
