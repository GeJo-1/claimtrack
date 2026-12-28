/**
 * ============================================================
 * FILE: client/src/auth/RouteGuards.test.tsx
 * PURPOSE: Proves signed-out visitors are sent to the sign-in page that matches the area they tried to open,
 *   and that signed-in people are kept off the sign-in pages.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the real guards with a fake server and a few stand-in pages. A visitor
 *   with no session opens a customer, staff, management and administration address; each must end up on its
 *   own sign-in page. A signed-in officer who opens a sign-in page is sent to the staff home instead.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (authorisation); Section 9 (tests)
 * ============================================================
 */

import { ROLES } from '@claimtrack/shared';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import { AuthProvider } from './AuthContext';
import { GuestOnly, RequireRole } from './RouteGuards';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

function fakeServer(signedIn: boolean): void {
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/auth/me') {
      return Promise.resolve(
        signedIn
          ? reply(200, {
              user: {
                id: 'u2',
                email: 'kofi.asante@claimtrack.demo',
                firstName: 'Kofi',
                lastName: 'Asante',
                role: 'CLAIMS_OFFICER',
              },
              csrfToken: 't',
            })
          : reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } }),
      );
    }
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

function renderAt(path: string) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<RequireRole roles={ROLES} />}>
              <Route path="/claims" element={<p>Claims page</p>} />
              <Route path="/staff/claims" element={<p>Staff queue</p>} />
              <Route path="/manage/audit" element={<p>Audit log</p>} />
              <Route path="/admin" element={<p>Admin home</p>} />
            </Route>
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<p>Customer sign-in page</p>} />
              <Route path="/staff-login" element={<p>Staff sign-in page</p>} />
              <Route path="/admin-login" element={<p>Administrator sign-in page</p>} />
            </Route>
            <Route path="/staff" element={<p>Staff home</p>} />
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

describe('a signed-out visitor', () => {
  it.each([
    ['/claims', 'Customer sign-in page'],
    ['/staff/claims', 'Staff sign-in page'],
    ['/manage/audit', 'Staff sign-in page'],
    ['/admin', 'Administrator sign-in page'],
  ])('who opens %s ends up on the right sign-in page', async (path, expected) => {
    fakeServer(false);
    renderAt(path);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });
});

describe('a signed-in officer', () => {
  it('is sent home from any sign-in page', async () => {
    fakeServer(true);
    renderAt('/login');
    expect(await screen.findByText('Staff home')).toBeInTheDocument();
  });

  it('can open the staff area', async () => {
    fakeServer(true);
    renderAt('/staff/claims');
    expect(await screen.findByText('Staff queue')).toBeInTheDocument();
  });
});
