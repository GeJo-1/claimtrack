/**
 * ============================================================
 * FILE: client/src/layouts/AppShell.test.tsx
 * PURPOSE: Proves the signed-in frame shows the phone tab bar to customers only (and not on the claim wizard),
 *   and keeps the right top menu for every role.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the real frame around a pretend page, with a fake sign-in state and a
 *   fake server for the unread count, once for each role. It reads the menus by their spoken names. Which menu
 *   is visible at which screen width is decided by the style sheet, so it is checked on real browsers by the
 *   end-to-end responsive tests, not here.
 * RELATED REQUIREMENT: Section 4 (roles); Section 7 (navigation per role); Goal 2 (accessibility)
 * ============================================================
 */

import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import { AppShell } from './AppShell';

const auth = vi.hoisted(() => ({ role: 'CUSTOMER' }));

vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      email: 'someone@claimtrack.demo',
      firstName: 'Kojo',
      lastName: 'Appiah',
      role: auth.role,
    },
    signOut: () => Promise.resolve(),
  }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  auth.role = 'CUSTOMER';
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ unreadCount: 2 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
});

function renderShell(path: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<p>Page body</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('the signed-in frame', () => {
  it('gives customers the phone tab bar, with the unread count', async () => {
    renderShell('/claims');

    const tabs = within(screen.getByRole('navigation', { name: 'Customer tabs' }));
    expect(tabs.getByRole('link', { name: 'My claims' })).toBeInTheDocument();
    expect(await tabs.findByRole('link', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
    expect(screen.getByText('Page body')).toBeInTheDocument();
  });

  it('keeps the top menu for customers too (the style sheet shows one or the other)', () => {
    renderShell('/claims');

    const main = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(main.getByRole('link', { name: 'My claims' })).toBeInTheDocument();
    expect(main.getByRole('link', { name: 'My profile' })).toBeInTheDocument();
  });

  it('leaves the tab bar out on the claim wizard, where the top menu stays', () => {
    renderShell('/claims/abc-123/edit');

    expect(screen.queryByRole('navigation', { name: 'Customer tabs' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it.each(['CLAIMS_OFFICER', 'SUPERVISOR', 'ADMIN'])('does not show the tab bar to %s', (role) => {
    auth.role = role;
    renderShell('/staff');

    expect(screen.queryByRole('navigation', { name: 'Customer tabs' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});
