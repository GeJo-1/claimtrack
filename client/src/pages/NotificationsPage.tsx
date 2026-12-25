/**
 * ============================================================
 * FILE: client/src/pages/NotificationsPage.tsx
 * PURPOSE: The list of notifications, with "mark as read" for one or for all.
 * USED BY: client/src/AppRoutes.tsx (at /notifications, for every signed-in role).
 * HOW IT WORKING (plain English): 1) loads the person's own notifications, newest first 2) unread
 *   ones carry the word "New", a bold title and a side bar, so they never rely on colour alone
 *   3) "Mark as read" and "Mark all as read" tell the server, then update the screen and the
 *   header bell straight away 4) "View claim" opens the claim and also marks the notification read.
 * RELATED REQUIREMENT: Goal 1 (traceability); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon, type IconName } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';
import { useNotifications } from '@/notifications/notificationsContext';
import type { NotificationItem } from '@/notifications/types';

/** Picks an icon from the kind of notification (anything unknown gets the bell). */
function iconFor(type: string): IconName {
  if (type.includes('INFO')) return 'chat';
  if (type.includes('DECISION') || type.includes('SETTLEMENT')) return 'seal';
  if (type.includes('STATUS')) return 'clipboard';
  return 'bell';
}

/** Draws the notifications page. */
export default function NotificationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { setUnreadCount } = useNotifications();
  const list = useApiData<{ notifications: NotificationItem[]; unreadCount: number }>(
    '/notifications',
  );

  // What the person has marked as read on this screen (the server has it too).
  const [justRead, setJustRead] = useState<ReadonlySet<string>>(new Set());
  const [allRead, setAllRead] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); // a notification id, or "all"

  const items = list.data?.notifications ?? [];
  const isUnread = (item: NotificationItem): boolean =>
    item.readAt === null && !allRead && !justRead.has(item.id);
  const unreadShown = items.filter(isUnread).length;

  async function markRead(id: string): Promise<void> {
    setBusy(id);
    try {
      const result = await api.post<{ unreadCount: number }>(`/notifications/${id}/read`, {});
      setJustRead((previous) => new Set(previous).add(id));
      setUnreadCount(result.unreadCount);
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setBusy(null);
    }
  }

  async function markAllRead(): Promise<void> {
    setBusy('all');
    try {
      const result = await api.post<{ unreadCount: number }>('/notifications/read-all', {});
      setAllRead(true);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1">Notifications</h1>
          {list.data ? (
            <p aria-live="polite" className="mt-1 text-ink/70">
              {unreadShown > 0 ? `${unreadShown} unread` : 'You are all caught up.'}
            </p>
          ) : null}
        </div>
        {items.length > 0 ? (
          <Button
            variant="secondary"
            icon="check"
            loading={busy === 'all'}
            disabled={unreadShown === 0}
            onClick={() => void markAllRead()}
          >
            Mark all as read
          </Button>
        ) : null}
      </div>

      {list.loading ? (
        <div role="status" aria-label="Loading your notifications" className="mt-6 grid gap-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : list.error !== undefined || list.data === undefined ? (
        <div className="mt-6">
          <ErrorState onRetry={list.reload} />
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon="bell"
            title="No notifications yet"
            description="When something changes on one of your claims, you will see it here."
          />
        </div>
      ) : (
        <ul className="mt-6 grid gap-3">
          {items.map((item) => {
            const unread = isUnread(item);
            return (
              <li key={item.id}>
                <Card className={cn('flex gap-4', unread && 'border-l-4 border-l-brand')}>
                  <Icon
                    name={iconFor(item.type)}
                    size={28}
                    weight="duotone"
                    className="mt-0.5 shrink-0 text-brand"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={cn('text-lg', unread ? 'font-bold' : 'font-semibold')}>
                        {item.title}
                      </h2>
                      {unread ? (
                        <span className="rounded-full bg-accent-500 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-on-accent">
                          New
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 wrap-break-word">{item.body}</p>
                    <p className="mt-1 text-sm text-ink/70">
                      <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {user?.role === 'CUSTOMER' && item.claimId ? (
                        <Link
                          to={`/claims/${item.claimId}`}
                          onClick={() => {
                            if (unread) void markRead(item.id);
                          }}
                          className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand"
                        >
                          View claim {item.claimReference ?? ''}
                          <Icon name="arrowRight" />
                        </Link>
                      ) : null}
                      {unread ? (
                        <Button
                          variant="secondary"
                          icon="check"
                          aria-label={`Mark as read: ${item.title}`}
                          loading={busy === item.id}
                          onClick={() => void markRead(item.id)}
                        >
                          Mark as read
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
