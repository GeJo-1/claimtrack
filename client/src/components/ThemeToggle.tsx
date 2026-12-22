/**
 * ============================================================
 * FILE: client/src/components/ThemeToggle.tsx
 * PURPOSE: The sun/moon button that switches between the light and dark theme.
 * USED BY: the signed-in header (AppShell) and the public header (PublicLayout).
 * HOW IT WORKS (plain English): an icon button that shows the OPPOSITE theme's symbol (a moon while
 *   the page is light, a sun while it is dark) and says in words what it will do. The choice is
 *   remembered by useTheme.
 * RELATED REQUIREMENT: Section 6.3 (light and dark themes); Goal 2 (accessibility)
 * ============================================================
 */

import { useTheme } from '@/lib/useTheme';
import { IconButton } from './IconButton';

/** Draws the theme switch. */
export function ThemeToggle({ className }: { className?: string | undefined }) {
  const { theme, toggle } = useTheme();
  return (
    <IconButton
      icon={theme === 'dark' ? 'sun' : 'moon'}
      label={theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'}
      onClick={toggle}
      {...(className ? { className } : {})}
    />
  );
}
