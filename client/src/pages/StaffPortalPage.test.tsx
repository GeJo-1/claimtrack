/**
 * ============================================================
 * FILE: client/src/pages/StaffPortalPage.test.tsx
 * PURPOSE: Proves the staff portal landing page is for staff only: it leads to the staff sign-in, offers no
 *   account creation, never loads customer claim types, and offers a signed-in person their workspace.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page inside the staff frame with a fake server, then checks the
 *   headings, the links and the requests the page made.
 * RELATED REQUIREMENT: Section 4 (roles); Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { PublicLayout } from '@/layouts/PublicLayout';
import { setCsrfToken } from '@/lib/api';
import StaffPortalPage from './StaffPortalPage';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

function fakeServer(signedInAs: 'CLAIMS_OFFICER' | null): void {
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/auth/me') {
      return Promise.resolve(
        signedInAs
          ? reply(200, {
              user: {
                id: 'u2',
                email: 'kofi.asante@claimtrack.demo',
                firstName: 'Kofi',
                lastName: 'Asante',
                role: signedInAs,
              },
              csrfToken: 't',
            })
          : reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } }),
      );
    }
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

function renderPortal() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/staff-portal']}>
          <Routes>
            <Route element={<PublicLayout portal="staff" />}>
              <Route path="/staff-portal" element={<StaffPortalPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

describe('the staff portal landing page', () => {
  it('shows the staff message and its three sections', async () => {
    fakeServer(null);
    renderPortal();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Work every claim, on the record.' }),
    ).toBeInTheDocument();
    for (const name of ['Claims officers', 'Supervisors', 'Built to be accountable']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
  });

  it('leads visitors to the STAFF sign-in and offers no account creation', async () => {
    fakeServer(null);
    renderPortal();

    for (const link of await screen.findAllByRole('link', { name: 'Sign in as staff' })) {
      expect(link).toHaveAttribute('href', '/staff-login');
    }
    for (const link of screen.getAllByRole('link', { name: 'Sign in' })) {
      expect(link).toHaveAttribute('href', '/staff-login');
    }
    expect(screen.queryByRole('link', { name: 'Create account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start a claim' })).not.toBeInTheDocument();
  });

  it('links to all three sign-in pages in the footer', async () => {
    fakeServer(null);
    renderPortal();
    await screen.findByRole('link', { name: 'Sign in as staff' });

    expect(screen.getByRole('link', { name: 'Customer sign-in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByRole('link', { name: 'Staff sign-in' })).toHaveAttribute(
      'href',
      '/staff-login',
    );
    expect(screen.getByRole('link', { name: 'Administrator sign-in' })).toHaveAttribute(
      'href',
      '/admin-login',
    );
  });

  it('never asks the server for customer claim types', async () => {
    fakeServer(null);
    renderPortal();
    await screen.findByRole('link', { name: 'Sign in as staff' });

    expect(fetchMock.mock.calls.some((call) => call[0] === '/api/claim-types')).toBe(false);
  });

  it('offers a signed-in officer their workspace instead of the sign-in', async () => {
    fakeServer('CLAIMS_OFFICER');
    renderPortal();

    const open = await screen.findByRole('link', { name: 'Open my workspace' });
    expect(open).toHaveAttribute('href', '/staff');
    expect(screen.queryByRole('link', { name: 'Sign in as staff' })).not.toBeInTheDocument();
  });
});
