/**
 * ============================================================
 * FILE: client/src/claims/StepFooter.tsx
 * PURPOSE: The bottom of every wizard step: the save status, a Back button and a Next button.
 * USED BY: the wizard steps.
 * HOW IT WORKING (plain English): if you give it an "onNext", the Next button is a plain
 *   button; if not, it submits the form it sits in (so pressing Enter also works). On phones
 *   the main button sits on top, where a thumb reaches it.
 * RELATED REQUIREMENT: Section 5.3 (wizard); Section 6.4 (mobile first)
 * ============================================================
 */

import type { ReactNode } from 'react';
import { Button } from '@/components/Button';

interface StepFooterProps {
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextLoading?: boolean;
  nextDisabled?: boolean;
  /** Usually a <SaveIndicator>. */
  status?: ReactNode;
}

/** Draws the step footer. */
export function StepFooter({
  onBack,
  onNext,
  nextLabel = 'Save and continue',
  nextLoading = false,
  nextDisabled = false,
  status,
}: StepFooterProps) {
  return (
    <div className="mt-8 border-t border-line pt-5">
      {status ? <div className="mb-4">{status}</div> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {onBack ? (
          <Button variant="secondary" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button
          type={onNext ? 'button' : 'submit'}
          size="lg"
          icon="arrowRight"
          loading={nextLoading}
          disabled={nextDisabled}
          onClick={onNext}
        >
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
