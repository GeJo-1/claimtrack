/**
 * ============================================================
 * FILE: client/src/pages/NotificationsPage.test.tsx
 * PURPOSE: Proves unread notifications are marked in words, and that marking as read works.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the page with a fake server holding one unread and one read
 *   notification. It checks the "New" marker, then marks one (and later all) as read and checks the
 *   marker disappears and the right requests were sent.
 * RELATED REQUIREMENT: Goal 1; Goal 2; Section 9 (tests)
 * ============================================================
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import { NotificationsProvider } from '@/notifications/NotificationsProvider';
import NotificationsPage from './NotificationsPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const LIST = {
  unreadCount: 1,
  notifications: [
    {
      id: 'n1',
      claimId: 'c1',
      claimReference: 'CLM-2026-000050',
      type: 'STATUS_CHANGED',
      title: 'We received your claim',
      body: 'We have received your claim.',
      readAt: null,
      createdAt: '2026-11-20T10:00:00.000Z',
    },
    {
      id: 'n2',
      claimId: 'c1',
      claimReference: 'CLM-2026-000050',
      type: 'STATUS_CHANGED',
      title: 'Status updated',
      body: 'Your claim is being reviewed.',
      readAt: '2026-11-19T10:00:00.000Z',
      createdAt: '2026-11-19T09:00:00.000Z',
    },
  ],
};

const sent = (url: string) =>
  fetchMock.mock.calls.some(([target, init]) => target === url && init?.method === 'POST');

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
  fetchMock.mockImplementation((url) => {
    if (url === '/api/auth/me') {
      return Promise.resolve(
        reply(200, {
          user: {
            id: 'u1',
            email: 'kojo.appiah@claimtrack.demo',
            firstName: 'Kojo',
            lastName: 'Appiah',
            role: 'CUSTOMER',
          },
          csrfToken: 't',
        }),
      );
    }
    if (url === '/api/notifications') return Promise.resolve(reply(200, LIST));
    if (url === '/api/notifications/unread-count')
      return Promise.resolve(reply(200, { unreadCount: 1 }));
    if (url === '/api/notifications/read-all' || url === '/api/notifications/n1/read')
      return Promise.resolve(reply(200, { unreadCount: 0 }));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
});

function renderPage() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>
          <NotificationsProvider>
            <NotificationsPage />
          </NotificationsProvider>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('NotificationsPage', () => {
  it('marks unread notifications with the word "New"', async () => {
    renderPage();
    const items = await screen.findAllByRole('listitem');
    expect(items[0]).toHaveTextContent('New');
    expect(items[1]).not.toHaveTextContent('New');
  });

  it('marks one notification as read', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Mark as read: We received your claim' }),
    );

    await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
    expect(sent('/api/notifications/n1/read')).toBe(true);
  });

  it('marks all notifications as read', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));

    await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
    expect(sent('/api/notifications/read-all')).toBe(true);
    expect(screen.getByText('You are all caught up.')).toBeInTheDocument();
  });
});
