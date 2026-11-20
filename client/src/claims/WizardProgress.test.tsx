/**
 * ============================================================
 * FILE: client/src/claims/WizardProgress.test.tsx
 * PURPOSE: Proves the progress bar only lets people open steps they have reached.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the bar at step 2 with step 3 reachable, then checks
 *   that an earlier step is a button, the current and unreached steps are not, and that
 *   clicking a reachable step reports its number.
 * RELATED REQUIREMENT: Section 5.3 (wizard); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WizardProgress } from './WizardProgress';

describe('WizardProgress', () => {
  it('lets people go back to a reached step, but not ahead to one they have not reached', async () => {
    const onGo = vi.fn();
    render(<WizardProgress current={2} reachable={3} onGo={onGo} />);

    expect(screen.queryByRole('button', { name: /Review and submit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /When and where/ })).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /Claim type/ }));
    expect(onGo).toHaveBeenCalledWith(1);
  });

  it('announces the current step', () => {
    const { container } = render(<WizardProgress current={2} reachable={2} onGo={vi.fn()} />);
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('When and where');
  });
});
