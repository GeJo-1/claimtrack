/**
 * ============================================================
 * FILE: client/src/claims/ClaimTimeline.tsx
 * PURPOSE: The list of everything that has happened on a claim, newest first.
 * USED BY: client/src/pages/ClaimDetailPage.tsx
 * HOW IT WORKS (plain English): the server sends only the events written for the customer (staff
 *   notes never reach this screen). Each shows an icon for its kind, the message, the exact
 *   date and time, and a status pill when the claim changed status. A thin line joins the
 *   entries, echoing the brand thread.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 5.2 (customers see their own timeline)
 * ============================================================
 */

import { Icon, type IconName } from '@/components/Icon';
import { StatusPill } from '@/components/StatusPill';
import { formatDateTime } from '@/lib/format';
import type { ClaimEventInfo, ClaimEventKind } from './types';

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

/** Draws the timeline for a list of events (oldest first, as the server sends them). */
export function ClaimTimeline({ events }: { events: ClaimEventInfo[] }) {
  if (events.length === 0)
    return <p className="text-ink/70">Nothing has happened on this claim yet.</p>;

  const newestFirst = [...events].reverse();
  return (
    <ol aria-label="Claim timeline">
      {newestFirst.map((event, index) => (
        <li key={`${event.createdAt}-${index}`} className="relative flex gap-3 pb-6 last:pb-0">
          {index < newestFirst.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute left-4.25 top-9 h-[calc(100%-2.25rem)] w-0.5 bg-ink/15"
            />
          ) : null}
          <span className="ct-medal relative z-10 grid size-9 shrink-0 place-items-center rounded-full text-brand">
            <Icon name={ICON_FOR_EVENT[event.type]} size={18} weight="duotone" accent />
          </span>
          <div className="min-w-0 pt-1">
            <p className="wrap-break-word font-medium">{event.message}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/70">
              <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
              {event.toStatus ? <StatusPill status={event.toStatus} /> : null}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
