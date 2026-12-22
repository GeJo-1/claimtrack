/**
 * ============================================================
 * FILE: client/src/components/ThemeToggle.test.tsx
 * PURPOSE: Proves the theme switch flips the page's theme and remembers the choice.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the switch, clicks it, and checks the "dark" class on the page and the
 *   saved choice, then clicks again to go back.
 * RELATED REQUIREMENT: Section 6.3 (light and dark themes); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

afterEach(() => {
  document.documentElement.classList.remove('dark');
  window.localStorage.clear();
});

describe('ThemeToggle', () => {
  it('switches to dark, remembers it, and switches back', () => {
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole('button', { name: 'Switch to the dark theme' }));
    expect(document.documentElement).toHaveClass('dark');
    expect(window.localStorage.getItem('claimtrack-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to the light theme' }));
    expect(document.documentElement).not.toHaveClass('dark');
    expect(window.localStorage.getItem('claimtrack-theme')).toBe('light');
  });
});
