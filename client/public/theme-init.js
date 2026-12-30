/* ============================================================
 * FILE: client/public/theme-init.js
 * PURPOSE: Applies the saved light/dark choice BEFORE the page paints, so there is no flash.
 * USED BY: client/index.html (loaded in the <head>, before the page is drawn).
 * HOW IT WORKS (plain English): 1) looks for the choice saved by the theme switch
 *   2) if there is none, follows the computer's own light/dark setting 3) adds the "dark"
 *   class to the page when dark is wanted. Any problem (for example storage blocked) is ignored.
 * WHY A SEPARATE FILE: the live site's security rules only allow scripts that come from our own
 *   files, never scripts written inside the page itself.
 * RELATED REQUIREMENT: Section 6 (design, dark mode); Section 5.1 (security headers)
 * ============================================================ */

/* global localStorage, window, document */
try {
  const saved = localStorage.getItem('claimtrack-theme');
  const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch {
  // Storage is blocked or unavailable: keep the default (light) look.
}
