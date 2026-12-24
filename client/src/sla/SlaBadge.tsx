/**
 * ============================================================
 * FILE: client/src/sla/SlaBadge.tsx
 * PURPOSE: The NIC deadline ring and its words ("3 days left", "Due today", "2 days overdue").
 * USED BY: the staff queue, the claim workspace header, and the SLA monitor.
 * HOW IT WORKS (plain English): 1) a small ring fills as the deadline gets closer: the filled part is
 *   the share of the allowed time already used 2) the ring is green while there is time, amber when
 *   2 or fewer days remain, red when 1 or fewer remain, and red with an exclamation mark once overdue
 *   (the server decides the colour, from the rules in one place) 3) the colour is NEVER the only
 *   signal: the words beside the ring say the same thing, and the ring itself is hidden from
 *   screen readers because the words already carry the meaning 4) "compact" shows just the short words,
 *   for table rows; the full version adds what is being waited for and the due date.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock (green, amber, red); Goal 2 (not colour alone)
 * ============================================================
 */

import { formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { SlaClock } from '@/staff/types';

// ------------------------------------------------------------
// SECTION 1: Words and colours
// ------------------------------------------------------------
const dayWord = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** The short answer: "3 days left", "Due today" or "2 days overdue". */
export function slaWords(clock: SlaClock): string {
  if (clock.daysLeft < 0) return `${dayWord(-clock.daysLeft)} overdue`;
  if (clock.daysLeft === 0) return 'Due today';
  return `${dayWord(clock.daysLeft)} left`;
}

const LEVEL_NAMES: Record<SlaClock['level'], string> = {
  GREEN: 'On track',
  AMBER: 'Getting close',
  RED: 'Urgent',
  OVERDUE: 'Overdue',
};

const RING_COLOR: Record<SlaClock['level'], string> = {
  GREEN: 'text-status-settled',
  AMBER: 'text-accent-500',
  RED: 'text-status-risk',
  OVERDUE: 'text-status-risk',
};

// ------------------------------------------------------------
// SECTION 2: The ring
// ------------------------------------------------------------
const RADIUS = 16;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function Ring({ clock, size }: { clock: SlaClock; size: number }) {
  const overdue = clock.level === 'OVERDUE';
  const used = overdue
    ? 1
    : Math.min(Math.max((clock.totalDays - clock.daysLeft) / Math.max(clock.totalDays, 1), 0), 1);

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={cn('shrink-0', RING_COLOR[clock.level])}
    >
      <circle
        cx="20"
        cy="20"
        r={RADIUS}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="5"
      />
      <circle
        cx="20"
        cy="20"
        r={RADIUS}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(used * CIRCUMFERENCE).toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`}
        transform="rotate(-90 20 20)"
      />
      <text
        x="20"
        y="20"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-ink text-[13px] font-bold"
      >
        {overdue ? '!' : clock.daysLeft}
      </text>
    </svg>
  );
}

// ------------------------------------------------------------
// SECTION 3: The badge
// ------------------------------------------------------------
export function SlaBadge({ clock, compact = false }: { clock: SlaClock; compact?: boolean }) {
  const words = slaWords(clock);
  return (
    <div
      className="inline-flex items-center gap-2"
      title={`${clock.stageLabel}. Due ${formatDate(clock.dueOn)}. ${LEVEL_NAMES[clock.level]}.`}
    >
      <Ring clock={clock} size={compact ? 32 : 44} />
      <div className="min-w-0 leading-tight">
        <p className="font-semibold">{words}</p>
        {compact ? (
          <p className="text-sm text-ink/70">{clock.stage === 'PAYMENT' ? 'Payment' : 'Voucher'}</p>
        ) : (
          <>
            <p className="text-sm text-ink/70">{clock.stageLabel}</p>
            <p className="text-sm text-ink/70">Due {formatDate(clock.dueOn)}</p>
          </>
        )}
      </div>
    </div>
  );
}
