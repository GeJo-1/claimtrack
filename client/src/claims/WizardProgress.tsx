/**
 * ============================================================
 * FILE: client/src/claims/WizardProgress.tsx
 * PURPOSE: Shows where the person is in the four wizard steps.
 * USED BY: the start page and the wizard page.
 * HOW IT WORKING (plain English): on a phone, one line ("Step 2 of 4: When and where") over a
 *   thin bar. On wider screens, four numbered stops joined by a line (the "thread" of the
 *   brand). Finished steps show a tick. Steps already reached can be clicked to go back; steps
 *   not reached yet cannot. The current step is announced to screen readers.
 * RELATED REQUIREMENT: Section 5.3 (step-by-step wizard); Goal 2 (accessibility, mobile first)
 * ============================================================
 */

import { WIZARD_STEPS } from '@claimtrack/shared';
import { Icon } from '@/components/Icon';
import { cn } from '@/lib/cn';

interface WizardProgressProps {
  /** The step being shown (1 to 4). */
  current: number;
  /** The furthest step the person may open. */
  reachable: number;
  /** Called with a step number when a reachable step is clicked. Leave out for a read-only bar. */
  onGo?: (step: number) => void;
}

/** Draws the progress indicator. */
export function WizardProgress({ current, reachable, onGo }: WizardProgressProps) {
  const total = WIZARD_STEPS.length;
  const currentLabel = WIZARD_STEPS.find((item) => item.step === current)?.label ?? '';

  return (
    <nav aria-label="Claim steps">
      {/* Phones: a sentence and a bar */}
      <div className="sm:hidden">
        <p className="font-semibold">
          Step {current} of {total}: <span className="text-brand">{currentLabel}</span>
        </p>
        <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10">
          <div
            className="h-full rounded-full bg-brand-solid"
            style={{ width: `${(current / total) * 100}%` }}
          />
        </div>
      </div>

      {/* Wider screens: numbered stops on a thread */}
      <ol className="hidden items-center sm:flex">
        {WIZARD_STEPS.map((item, index) => {
          const done = item.step < current;
          const active = item.step === current;
          const canGo = onGo !== undefined && !active && item.step <= reachable;
          const isLast = index === total - 1;

          const content = (
            <>
              <span
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold',
                  done && 'bg-brand-solid text-on-primary',
                  active && 'border-2 border-brand bg-card text-brand',
                  !done && !active && 'border border-edge bg-card text-ink/70',
                )}
              >
                {done ? <Icon name="check" size={18} weight="regular" /> : item.step}
              </span>
              <span
                className={cn('font-semibold', active ? 'text-ink' : 'text-ink/70 max-lg:sr-only')}
              >
                {item.label}
              </span>
            </>
          );

          return (
            <li key={item.step} className={cn('flex items-center', !isLast && 'flex-1')}>
              {canGo ? (
                <button
                  type="button"
                  onClick={() => onGo(item.step)}
                  className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full"
                >
                  {content}
                </button>
              ) : (
                <span
                  aria-current={active ? 'step' : undefined}
                  className="flex items-center gap-2"
                >
                  {content}
                </span>
              )}
              {isLast ? null : (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-3 h-0.5 flex-1 rounded-full',
                    done ? 'bg-brand-solid' : 'bg-ink/15',
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
