/**
 * ============================================================
 * FILE: client/src/components/Select.test.tsx
 * PURPOSE: Proves the custom drop-down opens, can be used with mouse and keyboard, and reports choices.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws a small drop-down, opens it, and checks that clicking an option
 *   or using the arrow keys and Enter picks it, Escape closes it, and typing letters jumps to an option.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 9 (tests)
 * ============================================================
 */

import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

function Demo({ onPick }: { onPick: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <Select
      label="Status"
      value={value}
      onChange={(event) => {
        setValue(event.target.value);
        onPick(event.target.value);
      }}
    >
      <option value="">Any status</option>
      <option value="OPEN">Open</option>
      <option value="DONE">Done ({3} claims)</option>
    </Select>
  );
}

describe('Select', () => {
  it('shows the chosen option and opens a list of all options', () => {
    render(<Demo onPick={vi.fn()} />);
    const box = screen.getByRole('combobox', { name: 'Status' });
    expect(box).toHaveTextContent('Any status');
    expect(box).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(box);

    expect(box).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.getByRole('option', { name: 'Done (3 claims)' })).toBeInTheDocument();
  });

  it('picks an option with the mouse and closes', () => {
    const onPick = vi.fn();
    render(<Demo onPick={onPick} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    fireEvent.click(screen.getByRole('option', { name: 'Open' }));

    expect(onPick).toHaveBeenCalledWith('OPEN');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Open');
  });

  it('works with the keyboard: arrows, Enter and Escape', () => {
    const onPick = vi.fn();
    render(<Demo onPick={onPick} />);
    const box = screen.getByRole('combobox', { name: 'Status' });

    fireEvent.keyDown(box, { key: 'ArrowDown' }); // opens, highlighting the first row
    fireEvent.keyDown(box, { key: 'ArrowDown' }); // second row
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith('OPEN');

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('jumps to an option when its first letters are typed', () => {
    const onPick = vi.fn();
    render(<Demo onPick={onPick} />);
    const box = screen.getByRole('combobox', { name: 'Status' });

    fireEvent.keyDown(box, { key: 'd' });
    fireEvent.keyDown(box, { key: 'Enter' });

    expect(onPick).toHaveBeenCalledWith('DONE');
  });

  it('does not open when disabled', () => {
    render(
      <Select label="Locked" value="" disabled>
        <option value="">None</option>
      </Select>,
    );
    fireEvent.click(screen.getByRole('combobox', { name: 'Locked' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
