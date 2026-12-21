/**
 * ============================================================
 * FILE: client/src/notifications/notificationsContext.ts
 * PURPOSE: The shared "how many unread?" number, so the header bell and the notifications page agree.
 * USED BY: NotificationsProvider, NotificationBell, NotificationsPage.
 * HOW IT WORKS (plain English): a small shared box holding the unread count. Whoever changes the
 *   number (the page, after marking as read) updates the box, and the bell redraws at once.
 * RELATED REQUIREMENT: Goal 1 (traceability)
 * ============================================================
 */

import { createContext, useContext } from 'react';

export type NotificationsApi = {
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  /** Asks the server for the latest count. Never throws. */
  refresh: () => Promise<void>;
};

export const NotificationsContext = createContext<NotificationsApi | null>(null);

/** Returns the shared unread count. Must be used inside <NotificationsProvider>. */
export function useNotifications(): NotificationsApi {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error('useNotifications must be used inside <NotificationsProvider>');
  return context;
}
