/**
 * ============================================================
 * FILE: client/src/notifications/NotificationsProvider.tsx
 * PURPOSE: Keeps the unread count fresh while a person is signed in.
 * USED BY: client/src/layouts/AppShell.tsx (wraps the whole signed-in area).
 * HOW IT WORKING (plain English): 1) asks the server for the unread count when the app opens
 *   2) asks again every minute while the tab is visible, and when the person returns to the tab
 *   3) if a check fails (offline, say) it quietly keeps the old number; the bell is a
 *   convenience and must never break the page.
 * RELATED REQUIREMENT: Goal 1 (traceability)
 * ============================================================
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { NotificationsContext, type NotificationsApi } from './notificationsContext';

const POLL_MS = 60_000;

/** Wrap the signed-in area in this once. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const result = await api.get<{ unreadCount: number }>('/notifications/unread-count');
      setUnreadCount(result.unreadCount);
    } catch {
      // Keep the old number: a failed check must never disturb the page.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const value = useMemo<NotificationsApi>(
    () => ({ unreadCount, setUnreadCount, refresh }),
    [unreadCount, refresh],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
