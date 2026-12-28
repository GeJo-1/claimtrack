/**
 * ============================================================
 * FILE: client/src/lib/useTheme.ts
 * PURPOSE: Lets the person switch between the light and dark look, and remembers the choice.
 * USED BY: client/src/components/ThemeToggle.tsx and the profile page
 * HOW IT WORKS (plain English): 1) the page already starts in the saved (or device) theme,
 *   decided by a tiny script in index.html before anything is drawn 2) this hook reads which theme
 *   is showing by looking for the "dark" class on the <html> element 3) switching adds or removes
 *   that class and saves the choice in this browser under "claimtrack-theme" (if the browser
 *   blocks storage, the switch still works, it just is not remembered) 4) every place that uses this
 *   hook (the header button and the profile page buttons) is told through a small browser event, so they
 *   always agree about which theme is showing.
 * RELATED REQUIREMENT: Section 6.3 (light and dark themes); Goal 2 (accessibility)
 * ============================================================
 */

import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'claimtrack-theme';
const CHANGE_EVENT = 'claimtrack-theme-change';

/** Which theme is showing right now. */
function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Returns the current theme, a function that flips it, and a function that sets it. */
export function useTheme(): { theme: Theme; toggle: () => void; setTheme: (next: Theme) => void } {
  const [theme, setThemeState] = useState<Theme>(currentTheme);

  // Stay in step with other copies of this hook (for example the header button).
  useEffect(() => {
    const onChange = (): void => setThemeState(currentTheme());
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, []);

  function setTheme(next: Theme): void {
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage blocked: the choice simply is not remembered
    }
    setThemeState(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  return { theme, setTheme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') };
}
