/**
 * ============================================================
 * FILE: client/src/staff/workspace/ActivityPanel.tsx
 * PURPOSE: Everything that has happened on the claim (the history) and, for supervisors, the audit log.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): 1) the history lists every event newest first with who did it and when;
 *   each one is marked "Internal" or "Customer sees this", so staff always know what was shared
 *   2) the audit panel appears only for people allowed to read the audit log (supervisors and
 *   administrators) and shows the latest security-relevant entries for this claim.
 * RELATED REQUIREMENT: Goal 1 (traceability); Goal 4 (accountability); Section 5.2 (audit:view)
 * ============================================================
 */

import { ROLE_LABELS, type Role } from '@claimtrack/shared';
import { Icon, type IconName } from '@/components/Icon';
import { StatusPill } from '@/components/StatusPill';
import type { ClaimEventKind } from '@/claims/types';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { fullName } from '../format';
import type { WorkspaceClaim } from '../types';
import { Panel } from './Panel';

const ICON_FOR_EVENT: Record<ClaimEventKind, IconName> = {
  CREATED: 'pencil',
  SUBMITTED: 'send',
  STATUS_CHANGED: 'clipboard',
  ASSIGNED: 'user',
  INFO_REQUESTED: 'chat',
  INFO_RESPONDED: 'chat',
  DOCUMENT_ADDED: 'document',
  RECOMMENDATION_RECORDED: 'clipboard',
  DECISION_MADE: 'seal',
  NOTE_ADDED: 'document',
};

/** "Claims officer" for a known role, or the raw word for anything else. */
function roleWords(role: string): string {
  return (ROLE_LABELS as Record<string, string>)[role as Role] ?? role;
}

export function ActivityPanel({ claim }: { claim: WorkspaceClaim }) {
  const newestFirst = [...claim.events].reverse();
  return (
    <Panel
      id="history"
      eyebrow="Traceability"
      title="History"
      aside={<p className="tabular text-sm text-ink/70">{claim.events.length} events</p>}
    >
      {newestFirst.length === 0 ? (
        <p className="text-ink/70">Nothing has happened on this claim yet.</p>
      ) : (
        <ol aria-label="Claim history">
          {newestFirst.map((event, index) => (
            <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
              {index < newestFirst.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-9 left-4.25 h-[calc(100%-2.25rem)] w-0.5 bg-ink/15"
                />
              ) : null}
              <span className="ct-medal relative z-10 grid size-9 shrink-0 place-items-center rounded-full text-brand">
                <Icon name={ICON_FOR_EVENT[event.type]} size={18} weight="duotone" accent />
              </span>
              <div className="min-w-0 pt-1">
                <p className="wrap-break-word font-medium">{event.message}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/70">
                  <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                  {event.actor ? (
                    <span>
                      {fullName(event.actor)} ({roleWords(event.actor.role)})
                    </span>
                  ) : (
                    <span>System</span>
                  )}
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-xs font-semibold',
                      event.visibleToCustomer
                        ? 'border-status-submitted/35 bg-status-submitted/12'
                        : 'border-ink/20 bg-ink/8',
                    )}
                  >
                    {event.visibleToCustomer ? 'Customer sees this' : 'Internal'}
                  </span>
                  {event.toStatus ? <StatusPill status={event.toStatus} /> : null}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export function AuditPanel({ claim }: { claim: WorkspaceClaim }) {
  if (!claim.canViewAudit) return null;
  return (
    <Panel
      id="audit"
      eyebrow="Supervisors and administrators"
      title="Audit log"
      aside={<p className="text-sm text-ink/70">Latest {claim.auditHistory.length} entries</p>}
    >
      {claim.auditHistory.length === 0 ? (
        <p className="text-ink/70">No audit entries for this claim yet.</p>
      ) : (
        <ul className="grid gap-2">
          {claim.auditHistory.map((entry) => (
            <li key={entry.id} className="rounded-card border border-line bg-well/50 px-3 py-2">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-mono text-sm font-semibold">{entry.action}</span>
                <time dateTime={entry.createdAt} className="text-sm text-ink/70">
                  {formatDateTime(entry.createdAt)}
                </time>
              </p>
              <p className="text-sm text-ink/80">
                {entry.actorLabel}
                {entry.actorRole ? ` (${roleWords(entry.actorRole)})` : ''}
              </p>
              {entry.detail ? (
                <p className="mt-0.5 text-sm wrap-break-word">{entry.detail}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
