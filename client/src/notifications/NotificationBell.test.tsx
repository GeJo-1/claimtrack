/**
 * ============================================================
 * FILE: client/src/notifications/NotificationBell.test.tsx
 * PURPOSE: Proves the bell announces the unread count in words and links to the page.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the bell with a fake server that says 3 are unread, then
 *   checks the link's spoken name and where it leads.
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from './NotificationBell';
import { NotificationsProvider } from './NotificationsProvider';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ unreadCount: 3 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
});

describe('NotificationBell', () => {
  it('says how many are unread and links to the notifications page', async () => {
    render(
      <MemoryRouter>
        <NotificationsProvider>
          <NotificationBell />
        </NotificationsProvider>
      </MemoryRouter>,
    );

    const bell = await screen.findByRole('link', { name: 'Notifications, 3 unread' });
    expect(bell).toHaveAttribute('href', '/notifications');
  });
});
