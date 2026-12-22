/**
 * ============================================================
 * FILE: client/src/notifications/NotificationBell.tsx
 * PURPOSE: The bell in the header, with a badge showing how many notifications are unread.
 * USED BY: client/src/layouts/AppShell.tsx
 * HOW IT WORKS (plain English): a link to the notifications page. The badge is for the eyes; the
 *   link's spoken name carries the same information ("Notifications, 3 unread"), so the count
 *   is never colour or shape alone. Hidden when there is nothing unread.
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 6.1 (never by colour alone)
 * ============================================================
 */

import { Link } from 'react-router';
import { Icon } from '@/components/Icon';
import { useNotifications } from './notificationsContext';

/** Draws the bell. */
export function NotificationBell() {
  const { unreadCount } = useNotifications();
  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  return (
    <Link
      to="/notifications"
      aria-label={label}
      className="ct-iconbtn relative grid size-11 shrink-0 place-items-center text-ink/80"
    >
      <Icon name="bell" size={24} weight={unreadCount > 0 ? 'duotone' : 'regular'} accent />
      {unreadCount > 0 ? (
        <span
          aria-hidden="true"
          className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-accent-500 px-1 text-xs font-bold text-ink shadow-[0_0_0_2px_var(--surface-card),0_0_10px_var(--brand-accent-500)]"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
