/**
 * ============================================================
 * FILE: client/src/manage/charts.tsx
 * PURPOSE: ClaimTrack's own small charts for the management dashboard: a count-up number, bars,
 *   columns and an area chart.
 * USED BY: client/src/pages/ManagementDashboardPage.tsx
 * HOW IT WORKS (plain English): 1) the charts are drawn by hand (plain boxes and one SVG), so they
 *   use ONLY our colour tokens and look like part of ClaimTrack, not a library's default 2) bars and
 *   columns grow from the baseline and numbers count up when the page opens; with "reduce motion"
 *   switched on in the person's system, everything simply appears at its final size 3) meaning is
 *   never carried by colour alone: every bar has its label and its number written beside it
 *   4) the area chart has a plain-words summary for screen readers and a tooltip on each day.
 * RELATED REQUIREMENT: Section 5.5 (dashboard charts); Section 6.3 (count-ups, bars that grow); Goal 2 (accessibility)
 * ============================================================
 */

import { animate } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: Motion helpers
// ------------------------------------------------------------

/** True when the person asked their system for less motion (or the browser cannot tell us). */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Becomes true a moment after the first draw, so bars can grow from zero. Always true if motion is reduced. */
function useGrown(): boolean {
  const [reduced] = useState(prefersReducedMotion);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (reduced) return undefined;
    const timer = window.setTimeout(() => setGrown(true), 40);
    return () => window.clearTimeout(timer);
  }, [reduced]);
  return reduced || grown;
}

const formatNumber = (value: number, decimals: number): string =>
  value.toLocaleString('en', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

// ------------------------------------------------------------
// SECTION 2: A number that counts up
// What it does: shows the animated number to the eye, and the final number to screen readers.
// ------------------------------------------------------------
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [reduced] = useState(prefersReducedMotion);
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (reduced) return undefined;
    const controls = animate(from.current, value, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (latest) => {
        from.current = latest;
        setShown(latest);
      },
    });
    return () => controls.stop();
  }, [value, reduced]);

  return (
    <>
      <span aria-hidden="true">{formatNumber(reduced ? value : shown, decimals)}</span>
      <span className="sr-only">{formatNumber(value, decimals)}</span>
    </>
  );
}

// ------------------------------------------------------------
// SECTION 3: Horizontal bars with their labels and numbers
// ------------------------------------------------------------
export type BarItem = {
  key: string;
  label: ReactNode;
  value: number;
  /** A full Tailwind background class from our tokens, e.g. "bg-status-review". */
  color: string;
};

export function BarList({ items, emptyText }: { items: BarItem[]; emptyText: string }) {
  const grown = useGrown();
  const largest = Math.max(...items.map((item) => item.value), 0);
  if (items.length === 0 || largest === 0)
    return <p className="py-6 text-center text-ink/70">{emptyText}</p>;

  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li key={item.key} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-medium wrap-break-word">{item.label}</span>
            <span className="tabular shrink-0 font-semibold">{item.value}</span>
          </div>
          <div
            aria-hidden="true"
            className="h-3 overflow-hidden rounded-full bg-well shadow-[var(--shadow-sunken)]"
          >
            <div
              className={cn(
                'h-full origin-left rounded-full shadow-[inset_0_1px_0_var(--lit)] transition-transform duration-700 ease-out motion-reduce:transition-none',
                item.color,
              )}
              style={{
                width: `${(item.value / largest) * 100}%`,
                transform: grown ? 'scaleX(1)' : 'scaleX(0)',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------
// SECTION 4: Vertical columns (for the ageing buckets)
// ------------------------------------------------------------
export type ColumnItem = { key: string; label: string; value: number; color: string };

export function ColumnChart({ items, emptyText }: { items: ColumnItem[]; emptyText: string }) {
  const grown = useGrown();
  const largest = Math.max(...items.map((item) => item.value), 0);
  if (items.length === 0 || largest === 0)
    return <p className="py-6 text-center text-ink/70">{emptyText}</p>;

  return (
    <ul className="grid grid-cols-4 gap-3">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col items-center gap-2">
          <span className="tabular text-h3 font-bold">{item.value}</span>
          <div
            aria-hidden="true"
            className="flex h-36 w-full items-end rounded-card bg-well px-2 pt-2 shadow-[var(--shadow-sunken)]"
          >
            <div
              className={cn(
                'w-full origin-bottom rounded-t-control shadow-[inset_0_1px_0_var(--lit)] transition-transform duration-700 ease-out motion-reduce:transition-none',
                item.color,
              )}
              style={{
                height: `${Math.max((item.value / largest) * 100, item.value > 0 ? 4 : 0)}%`,
                transform: grown ? 'scaleY(1)' : 'scaleY(0)',
              }}
            />
          </div>
          <span className="text-center text-sm font-medium text-ink/80">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------
// SECTION 5: The area chart (claims received per day)
// What it does: draws one soft area with a line on top, a dot on each day with a tooltip, and the
//   first date, last date and busiest count written underneath.
// ------------------------------------------------------------
export type DayPoint = { date: string; count: number };

const WIDTH = 600;
const HEIGHT = 170;
const PAD_X = 8;
const PAD_TOP = 14;
const PAD_BOTTOM = 10;

const dayLabel = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export function AreaChart({ points, summary }: { points: DayPoint[]; summary: string }) {
  const gradientId = useId();
  const grown = useGrown();
  const busiest = Math.max(...points.map((point) => point.count), 0);
  const largest = Math.max(busiest, 1); // the tallest point sits at the top; never divide by zero
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const step = (WIDTH - PAD_X * 2) / Math.max(points.length - 1, 1);
  const xOf = (index: number) => PAD_X + index * step;
  const yOf = (count: number) => PAD_TOP + (1 - count / largest) * (HEIGHT - PAD_TOP - PAD_BOTTOM);
  const line = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${xOf(index).toFixed(1)} ${yOf(point.count).toFixed(1)}`,
    )
    .join(' ');
  const area = `${line} L${xOf(points.length - 1).toFixed(1)} ${HEIGHT - PAD_BOTTOM} L${PAD_X} ${HEIGHT - PAD_BOTTOM} Z`;

  return (
    <figure>
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full overflow-visible"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--brand-primary-500)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--brand-primary-500)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((fraction) => (
          <line
            key={fraction}
            x1={PAD_X}
            x2={WIDTH - PAD_X}
            y1={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
            y2={PAD_TOP + fraction * (HEIGHT - PAD_TOP - PAD_BOTTOM)}
            stroke="currentColor"
            strokeOpacity="0.1"
            strokeDasharray="3 5"
          />
        ))}
        <g
          style={{
            opacity: grown ? 1 : 0,
            transform: grown ? 'none' : 'translateY(10px)',
            transition: 'opacity 700ms ease-out, transform 700ms ease-out',
          }}
        >
          <path d={area} fill={`url(#${gradientId})`} />
          <path
            d={line}
            fill="none"
            stroke="var(--brand-primary-500)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.map((point, index) => (
            <circle
              key={point.date}
              cx={xOf(index)}
              cy={yOf(point.count)}
              r={point.count > 0 ? 3.5 : 2}
              fill={point.count > 0 ? 'var(--brand-accent-500)' : 'var(--brand-primary-500)'}
              fillOpacity={point.count > 0 ? 1 : 0.5}
            >
              <title>{`${dayLabel(point.date)}: ${point.count} received`}</title>
            </circle>
          ))}
        </g>
      </svg>
      <figcaption className="mt-2 flex justify-between text-sm text-ink/70">
        <span>{dayLabel(first.date)}</span>
        <span>Busiest day: {busiest}</span>
        <span>{dayLabel(last.date)}</span>
      </figcaption>
    </figure>
  );
}
