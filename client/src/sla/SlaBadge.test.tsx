/**
 * ============================================================
 * FILE: client/src/sla/SlaBadge.test.tsx
 * PURPOSE: Proves the NIC deadline badge says the right words for each situation and never relies on colour alone.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the badge for a clock that is on track, due today, and overdue, and
 *   checks the words, the stage, the due date, the short version for table rows, and that the ring itself
 *   is hidden from screen readers (the words carry the meaning).
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock; Goal 2 (not colour alone); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SlaClock } from '@/staff/types';
import { SlaBadge, slaWords } from './SlaBadge';

function clock(overrides: Partial<SlaClock> = {}): SlaClock {
  return {
    stage: 'DISCHARGE_VOUCHER',
    stageLabel: 'Discharge voucher to be signed',
    startedOn: '2026-12-18',
    dueOn: '2026-12-23',
    daysLeft: 3,
    totalDays: 3,
    dayType: 'working',
    level: 'GREEN',
    ...overrides,
  };
}

describe('slaWords', () => {
  it('says days left, due today, or days overdue', () => {
    expect(slaWords(clock({ daysLeft: 3 }))).toBe('3 days left');
    expect(slaWords(clock({ daysLeft: 1, level: 'RED' }))).toBe('1 day left');
    expect(slaWords(clock({ daysLeft: 0, level: 'RED' }))).toBe('Due today');
    expect(slaWords(clock({ daysLeft: -1, level: 'OVERDUE' }))).toBe('1 day overdue');
    expect(slaWords(clock({ daysLeft: -4, level: 'OVERDUE' }))).toBe('4 days overdue');
  });
});

describe('SlaBadge', () => {
  it('shows the words, what is being waited for and the due date', () => {
    render(<SlaBadge clock={clock()} />);
    expect(screen.getByText('3 days left')).toBeInTheDocument();
    expect(screen.getByText('Discharge voucher to be signed')).toBeInTheDocument();
    expect(screen.getByText(/^Due /)).toBeInTheDocument();
  });

  it('hides the ring from screen readers, because the words say the same thing', () => {
    const { container } = render(<SlaBadge clock={clock({ daysLeft: -2, level: 'OVERDUE' })} />);
    expect(screen.getByText('2 days overdue')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('svg')).toHaveTextContent('!');
  });

  it('shows only a short stage name in the compact version', () => {
    render(
      <SlaBadge compact clock={clock({ stage: 'PAYMENT', stageLabel: 'Payment to be made' })} />,
    );
    expect(screen.getByText('Payment')).toBeInTheDocument();
    expect(screen.queryByText('Payment to be made')).not.toBeInTheDocument();
  });
});
