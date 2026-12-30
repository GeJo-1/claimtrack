/**
 * ============================================================
 * FILE: client/src/components/StatusPill.tsx
 * PURPOSE: A small rounded label that shows a claim's status.
 * USED BY: the claim lists, the queue table, claim detail pages, the dashboard.
 * HOW IT WORKS (plain English): 1) takes a status from the SHARED package
 *   2) looks up its icon and colour (a tinted pill with a matching fine outline and a lit top edge) 3) takes the words from the shared labels
 *   4) the icon and the word both carry the meaning, never colour alone.
 *   If someone adds a new status to the shared list but forgets a style here,
 *   the code will not compile, so nothing is left unstyled.
 * RELATED REQUIREMENT: Section 6.1: status colours consistent, never colour alone
 * ============================================================
 */

import { CLAIM_STATUS_LABELS, type ClaimStatus } from '@claimtrack/shared';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Styles per status
// What it does: icon and colour classes for each status.
// Why: class names are written out in full so Tailwind can find them.
// ------------------------------------------------------------
const STATUS_STYLE: Record<ClaimStatus, { icon: IconName; tint: string; iconColor: string }> = {
  DRAFT: { icon: 'pencil', tint: 'bg-ink/8 border-ink/20', iconColor: 'text-ink' },
  SUBMITTED: {
    icon: 'send',
    tint: 'bg-status-submitted/14 border-status-submitted/35',
    iconColor: 'text-status-submitted',
  },
  UNDER_REVIEW: {
    icon: 'search',
    tint: 'bg-status-review/14 border-status-review/35',
    iconColor: 'text-status-review',
  },
  INFORMATION_REQUESTED: {
    icon: 'chat',
    tint: 'bg-status-info/16 border-status-info/45',
    iconColor: 'text-status-info',
  },
  ASSESSMENT: {
    icon: 'clipboard',
    tint: 'bg-status-assessment/14 border-status-assessment/35',
    iconColor: 'text-status-assessment',
  },
  DECISION_PENDING: {
    icon: 'clock',
    tint: 'bg-status-assessment/14 border-status-assessment/35',
    iconColor: 'text-status-assessment',
  },
  APPROVED: {
    icon: 'check',
    tint: 'bg-status-settled/14 border-status-settled/35',
    iconColor: 'text-status-settled',
  },
  DECLINED: {
    icon: 'close',
    tint: 'bg-status-declined/14 border-status-declined/35',
    iconColor: 'text-status-declined',
  },
  SETTLEMENT_RECORDED: {
    icon: 'seal',
    tint: 'bg-status-settled/14 border-status-settled/35',
    iconColor: 'text-status-settled',
  },
  CLOSED: { icon: 'shield', tint: 'bg-ink/8 border-ink/20', iconColor: 'text-ink' },
};

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------

/** Draws the pill for one status. */
export function StatusPill({ status, className }: { status: ClaimStatus; className?: string }) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pr-3 pl-2 text-sm font-semibold text-ink',
        'shadow-[inset_0_1px_0_var(--lit),inset_0_-2px_0_color-mix(in_srgb,var(--shadow-tint)_6%,transparent),0_2px_0_color-mix(in_srgb,var(--shadow-tint)_14%,transparent),0_4px_6px_-3px_color-mix(in_srgb,var(--shadow-tint)_18%,transparent)]',
        style.tint,
        className,
      )}
    >
      <Icon name={style.icon} size={18} weight="duotone" className={style.iconColor} />
      {CLAIM_STATUS_LABELS[status]}
    </span>
  );
}
