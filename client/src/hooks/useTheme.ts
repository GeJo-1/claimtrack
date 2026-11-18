/**
 * ============================================================
 * FILE: client/src/hooks/useTheme.ts
 * PURPOSE: Lets any screen read and switch between light and dark mode.
 * USED BY: any component with a theme toggle (the profile page, later).
 * HOW IT WORKS (plain English): 1) starts from whatever the page already
 *   chose 2) toggling adds or removes the "dark" class on <html>
 *   3) remembers the choice in the browser so it survives a refresh.
 * RELATED REQUIREMENT: Section 6.1: light AND dark mode, remembered
 * ============================================================
 */

import { useEffect, useState } from 'react';

// ------------------------------------------------------------
// SECTION 1: Constants and types
// ------------------------------------------------------------
const STORAGE_KEY = 'claimtrack-theme';
type Theme = 'light' | 'dark';

// ------------------------------------------------------------
// SECTION 2: The hook
// What it does: returns the current theme and a function to flip it.
// Why: keeps theme logic in one place instead of copying it into screens.
// ------------------------------------------------------------

/** Returns { theme, toggleTheme }. */
export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Some private-browsing modes block storage; the theme still works for this visit.
    }
  }, [theme]);

  return { theme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}
