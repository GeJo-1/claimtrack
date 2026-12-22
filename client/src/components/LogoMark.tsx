/**
 * ============================================================
 * FILE: client/src/components/LogoMark.tsx
 * PURPOSE: The ClaimTrack logo mark: a shield with a "tracking thread" that ends in a glowing dot.
 * USED BY: headers, the login page and the loading screens.
 * HOW IT WORKS (plain English): draws an SVG whose colours come from the brand tokens. The shield
 *   is shaded teal from light to dark with a bright rim along its top edge and a soft glassy cap, so
 *   it looks like a small raised badge. The thread is our recurring visual motif: it returns in
 *   the status tracker, the timeline and the loaders. The amber bead at its end glows.
 * RELATED REQUIREMENT: Section 6.0: bespoke logo mark and consistent motif
 * ============================================================
 */

import { useId } from 'react';

// ------------------------------------------------------------
// SECTION 1: The logo component
// ------------------------------------------------------------
interface LogoMarkProps {
  size?: number;
  /** True when a visible name sits next to the mark, so screen readers skip the picture. */
  decorative?: boolean;
}

/** Draws the logo at the given pixel size (default 32). */
export function LogoMark({ size = 32, decorative = false }: LogoMarkProps) {
  // Each copy of the logo needs its own gradient names, or copies would share one another's.
  const uid = useId().replace(/:/g, '');
  const body = `${uid}-body`;
  const rim = `${uid}-rim`;
  const bead = `${uid}-bead`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'ClaimTrack logo' })}
    >
      <defs>
        <linearGradient id={body} x1="16" y1="2.5" x2="16" y2="29.5" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--brand-primary-500)' }} />
          <stop offset="0.55" style={{ stopColor: 'var(--brand-primary-700)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-primary-900)' }} />
        </linearGradient>
        <linearGradient id={rim} x1="16" y1="2.5" x2="16" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={bead} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" style={{ stopColor: 'var(--brand-accent-300)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand-accent-500)' }} />
        </radialGradient>
      </defs>

      {/* The shield body */}
      <path
        d="M16 2.5 4.5 6.8v8.4c0 7 4.8 11.9 11.5 14.3 6.7-2.4 11.5-7.3 11.5-14.3V6.8L16 2.5Z"
        fill={`url(#${body})`}
      />
      {/* A glassy cap over the top half, and the bright rim catching the light */}
      <path
        d="M16 2.5 4.5 6.8v6.2c3.9 1.7 8.3 1.6 11.5-.9 3.2 2.5 7.6 2.6 11.5.9V6.8L16 2.5Z"
        fill="#fff"
        fillOpacity="0.13"
      />
      <path
        d="M16 3.3 5.3 7.3v7.9c0 6.6 4.5 11.2 10.7 13.5 6.2-2.3 10.7-6.9 10.7-13.5V7.3L16 3.3Z"
        stroke={`url(#${rim})`}
        strokeWidth="1"
      />

      {/* The tracking thread and its glowing bead */}
      <path
        d="M8.5 18.5c3.5 0 4-6.5 7.5-6.5s4 5.5 7.5 1"
        className="stroke-primary-100"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="23.5" cy="13" r="3.6" className="fill-accent-500" fillOpacity="0.28" />
      <circle cx="23.5" cy="13" r="2.2" fill={`url(#${bead})`} />
    </svg>
  );
}
