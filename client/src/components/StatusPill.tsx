/**
 * ============================================================
 * FILE: client/src/components/StatusPill.tsx
 * PURPOSE: A small rounded label that shows a claim's status.
 * USED BY: the claim lists, the queue table, claim detail pages, the dashboard.
 * HOW IT WORKS (plain English): 1) looks up the label, icon and colour for the
 *   status 2) draws a tinted pill with dark/light text for readability
 *   3) the icon and the word both carry the meaning, never colour alone.
 * RELATED REQUIREMENT: Section 6.1: status colours consistent, never colour alone
 * NOTE: the status list will move to the shared package in Stage 2, so the
 *       client and server use one definition.
 * ============================================================
 */

import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Status definitions
// What it does: for each status, the words, the icon and the colour classes.
// Why: colour class names are written out in full so Tailwind can find them.
// ------------------------------------------------------------
export type ClaimStatus =
  | 'draft'
  | 'submitted'
  | 'underReview'
  | 'infoRequested'
  | 'assessment'
  | 'approved'
  | 'settled'
  | 'declined'
  | 'atRisk';

const STATUS_STYLE: Record<
  ClaimStatus,
  { label: string; icon: IconName; tint: string; iconColor: string }
> = {
  draft: { label: 'Draft', icon: 'pencil', tint: 'bg-ink/10', iconColor: 'text-ink' },
  submitted: {
    label: 'Submitted',
    icon: 'send',
    tint: 'bg-status-submitted/15',
    iconColor: 'text-status-submitted',
  },
  underReview: {
    label: 'Under review',
    icon: 'search',
    tint: 'bg-status-review/15',
    iconColor: 'text-status-review',
  },
  infoRequested: {
    label: 'Information requested',
    icon: 'chat',
    tint: 'bg-status-info/15',
    iconColor: 'text-status-info',
  },
  assessment: {
    label: 'Assessment',
    icon: 'clipboard',
    tint: 'bg-status-assessment/15',
    iconColor: 'text-status-assessment',
  },
  approved: {
    label: 'Approved',
    icon: 'check',
    tint: 'bg-status-settled/15',
    iconColor: 'text-status-settled',
  },
  settled: {
    label: 'Settlement recorded',
    icon: 'seal',
    tint: 'bg-status-settled/15',
    iconColor: 'text-status-settled',
  },
  declined: {
    label: 'Declined',
    icon: 'close',
    tint: 'bg-status-declined/15',
    iconColor: 'text-status-declined',
  },
  atRisk: {
    label: 'At risk',
    icon: 'warning',
    tint: 'bg-status-risk/15',
    iconColor: 'text-status-risk',
  },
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
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold text-ink',
        style.tint,
        className,
      )}
    >
      <Icon name={style.icon} size={16} weight="duotone" className={style.iconColor} />
      {style.label}
    </span>
  );
}
