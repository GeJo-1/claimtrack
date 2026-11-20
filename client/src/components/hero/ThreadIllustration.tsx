/**
 * ============================================================
 * FILE: client/src/components/hero/ThreadIllustration.tsx
 * PURPOSE: The flat (SVG) version of the hero: the claim "thread" with its stage markers.
 * USED BY: client/src/components/hero/Hero3D.tsx
 * HOW IT WORKS (plain English): one curved line with seven markers on it. The first five are
 *   filled (stages passed) and an amber bead sits on the fifth (where the claim is now). It
 *   shows instantly, is the version phones see, and stays on screen if 3D is unavailable.
 * RELATED REQUIREMENT: Section 6.2 (hero); Goal 1 (traceability, shown visually)
 * ============================================================
 */

import { cn } from '@/lib/cn';

// Points that lie exactly on the curve below (worked out from its curve formula).
const MARKERS: [number, number][] = [
  [30, 260],
  [126, 210],
  [200, 160],
  [242, 144],
  [274, 110],
  [311, 76],
  [370, 60],
];
const PASSED = 5;

/** Draws the flat thread picture. Decorative, so hidden from screen readers. */
export function ThreadIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 320"
      aria-hidden="true"
      fill="none"
      className={cn('text-brand', className)}
    >
      <path
        d="M30 260 C130 260 130 160 200 160 S270 60 370 60"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
      {MARKERS.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={index < PASSED ? 11 : 9}
          strokeWidth="4"
          className={cn('stroke-current', index < PASSED ? 'fill-primary-300' : 'fill-card')}
        />
      ))}
      <circle cx="274" cy="110" r="15" className="fill-accent-500" />
    </svg>
  );
}
