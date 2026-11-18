/**
 * ============================================================
 * FILE: client/src/components/LogoMark.tsx
 * PURPOSE: The ClaimTrack logo mark: a shield with a "tracking thread" that ends in a dot.
 * USED BY: headers, the login page and the loading screens.
 * HOW IT WORKS (plain English): draws an SVG whose colours come from the
 *   brand tokens. The thread is our recurring visual motif: it returns in
 *   the status tracker, the timeline and the loaders.
 * RELATED REQUIREMENT: Section 6.0: bespoke logo mark and consistent motif
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The logo component
// ------------------------------------------------------------

/** Draws the logo at the given pixel size (default 32). */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label="ClaimTrack logo"
    >
      <path
        d="M16 2.5 4.5 6.8v8.4c0 7 4.8 11.9 11.5 14.3 6.7-2.4 11.5-7.3 11.5-14.3V6.8L16 2.5Z"
        className="fill-primary-700"
      />
      <path
        d="M8.5 18.5c3.5 0 4-6.5 7.5-6.5s4 5.5 7.5 1"
        className="stroke-primary-100"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="23.5" cy="13" r="2" className="fill-accent-500" />
    </svg>
  );
}
