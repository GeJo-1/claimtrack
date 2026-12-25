/**
 * ============================================================
 * FILE: client/src/components/DatePicker.test.tsx
 * PURPOSE: Proves ClaimTrack's own calendar chooses dates correctly, respects limits and works by keyboard.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): the computer's clock is fixed to Thursday 24 December 2026 so "today" is
 *   always the same. The tests open the calendar and check: the closed box shows words or a prompt; it opens
 *   on the chosen month (or today's); clicking a day gives back plain "2026-12-09" text and closes; the
 *   next-month arrow and the month-and-year view move around; days outside min and max cannot be chosen;
 *   Today and Clear work; arrow keys, Page Down and Escape work and give focus back to the box; clicking
 *   outside closes it; and an error message is shown and announced.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.3 (custom controls); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatePicker } from './DatePicker';

function Harness({
  initial = '',
  min,
  max,
  error,
  onChange,
  onBlur,
}: {
  initial?: string;
  min?: string;
  max?: string;
  error?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <DatePicker
      label="From"
      value={value}
      min={min}
      max={max}
      error={error}
      onBlur={onBlur}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

const box = () => screen.getByRole('button', { name: 'From' });
const openIt = () => fireEvent.click(box());
const day = (label: string) => screen.getByRole('button', { name: label });

beforeEach(() => {
  // Only the clock is faked, so waiting helpers keep working. Thursday 24 December 2026, midday.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DatePicker: the closed box', () => {
  it('asks for a date when empty and shows the chosen day in words otherwise', () => {
    const { unmount } = render(<Harness />);
    expect(box()).toHaveTextContent('Choose a date');
    unmount();

    render(<Harness initial="2026-03-15" />);
    expect(box()).toHaveTextContent('15 Mar 2026');
  });

  it('shows and announces an error', () => {
    render(<Harness error="Pick a date within the last year." />);
    expect(screen.getByText('Pick a date within the last year.')).toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('DatePicker: choosing', () => {
  it('opens on today when empty, marks today, and hands back plain text when a day is clicked', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    openIt();

    expect(screen.getByRole('dialog', { name: 'Choose a date for From' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'December 2026' })).toBeInTheDocument();
    expect(day('Thursday 24 December 2026')).toHaveAttribute('aria-current', 'date');

    fireEvent.click(day('Wednesday 9 December 2026'));
    expect(onChange).toHaveBeenCalledWith('2026-12-09');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(box()).toHaveTextContent('9 Dec 2026');
    expect(box()).toHaveFocus();
  });

  it('opens on the month of the chosen day and marks it selected', () => {
    render(<Harness initial="2026-03-15" />);
    openIt();

    expect(screen.getByRole('button', { name: 'March 2026' })).toBeInTheDocument();
    const selected = day('Sunday 15 March 2026');
    expect(selected.closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('moves between months with the arrows', () => {
    render(<Harness />);
    openIt();

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('button', { name: 'January 2027' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('button', { name: 'November 2026' })).toBeInTheDocument();
  });

  it('jumps to another month and year through the month view', () => {
    render(<Harness />);
    openIt();

    fireEvent.click(screen.getByRole('button', { name: 'December 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));
    expect(screen.getByRole('button', { name: '2025' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'March 2025' }));

    expect(screen.getByRole('button', { name: 'March 2025' })).toBeInTheDocument(); // back to the days, now in March 2025
    expect(day('Monday 24 March 2025')).toBeInTheDocument();
  });

  it('has a Today button and, once a date is chosen, a Clear button', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    openIt();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-12-24');

    openIt();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(box()).toHaveTextContent('Choose a date');
  });
});

describe('DatePicker: limits', () => {
  it('will not choose a day outside min and max, and says so to screen readers', () => {
    const onChange = vi.fn();
    render(<Harness min="2026-12-10" max="2026-12-20" onChange={onChange} />);
    openIt();

    const tooEarly = day('Wednesday 9 December 2026');
    expect(tooEarly).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(tooEarly);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Today (24 Dec) is after the latest allowed day, so the Today button is off too.
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();

    fireEvent.click(day('Thursday 10 December 2026'));
    expect(onChange).toHaveBeenCalledWith('2026-12-10');
  });
});

describe('DatePicker: keyboard and closing', () => {
  it('puts focus on the current day, moves with the arrow keys and Page Up, and closes with Escape', async () => {
    const onBlur = vi.fn();
    render(<Harness initial="2026-12-24" onBlur={onBlur} />);
    openIt();

    await waitFor(() => expect(day('Thursday 24 December 2026')).toHaveFocus());

    fireEvent.keyDown(day('Thursday 24 December 2026'), { key: 'ArrowRight' });
    await waitFor(() => expect(day('Friday 25 December 2026')).toHaveFocus());

    // A week down from 25 December is 1 January: the calendar follows into the next month.
    fireEvent.keyDown(day('Friday 25 December 2026'), { key: 'ArrowDown' });
    await waitFor(() => expect(day('Friday 1 January 2027')).toHaveFocus());
    expect(screen.getByRole('button', { name: 'January 2027' })).toBeInTheDocument();

    fireEvent.keyDown(day('Friday 1 January 2027'), { key: 'PageUp' });
    await waitFor(() => expect(day('Tuesday 1 December 2026')).toHaveFocus());

    fireEvent.keyDown(day('Tuesday 1 December 2026'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(box()).toHaveFocus();
    expect(onBlur).toHaveBeenCalled();
    // Escape closed it without changing the date.
    expect(box()).toHaveTextContent('24 Dec 2026');
  });

  it('closes when the page outside it is clicked', () => {
    render(<Harness />);
    openIt();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens from the keyboard with the Down arrow', () => {
    render(<Harness />);
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
