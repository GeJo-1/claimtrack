/**
 * ============================================================
 * FILE: client/src/pages/AdminLoginPage.test.tsx
 * PURPOSE: Proves the administrator sign-in page tells the server which page it is, offers only its own
 *   demo shortcuts, links to the other two sign-in pages, and moves a signed-in person home.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the real page with the real sign-in state, but a fake
 *   server answers the network calls. Then it types like a person and checks the screen and the request.
 * RELATED REQUIREMENT: Section 5.1 (login); Section 4 (roles); Goal 2 (accessible forms); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { GuestOnly } from '@/auth/RouteGuards';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import AdminLoginPage from './AdminLoginPage';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();
const loginCalls = () => fetchMock.mock.calls.filter((call) => call[0] === '/api/auth/login');

/** What the page sent to the server when it signed in (the first sign-in request). */
function loginBody(): unknown {
  const init = loginCalls()[0]?.[1] as { body?: unknown } | undefined;
  return JSON.parse(String(init?.body));
}

/** A fake server: nobody is signed in at first; "login" answers with whatever the test chooses. */
function fakeServer(loginAnswer: () => Response): void {
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/auth/me')
      return Promise.resolve(
        reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } }),
      );
    if (url === '/api/auth/login') return Promise.resolve(loginAnswer());
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

const SIGNED_IN = {
  user: {
    id: 'u9',
    email: 'efua.owusu@claimtrack.demo',
    firstName: 'Efua',
    lastName: 'Owusu',
    role: 'ADMIN',
  },
  csrfToken: 'token-123',
};

function renderPage() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin-login']}>
          <Routes>
            <Route element={<GuestOnly />}>
              <Route path="/admin-login" element={<AdminLoginPage />} />
            </Route>
            <Route path="/admin" element={<p>Admin home</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('VITE_DEMO_MODE', 'true'); // the demo shortcuts are shown
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the administrator sign-in page', () => {
  it('has its own heading and no way to create an account', async () => {
    fakeServer(() => reply(200, {}));
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Administrator sign-in' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /create/i })).not.toBeInTheDocument();
  });

  it('offers demo shortcuts only for its own kind of person', async () => {
    fakeServer(() => reply(200, {}));
    renderPage();
    await screen.findByLabelText('Email address');

    expect(screen.getByRole('button', { name: 'Administrator' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Customer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Claims officer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Supervisor' })).not.toBeInTheDocument();
  });

  it('links to the other two sign-in pages', async () => {
    fakeServer(() => reply(200, {}));
    renderPage();
    await screen.findByLabelText('Email address');

    for (const [name, href] of [
      ['Customer sign-in', '/login'],
      ['Staff sign-in', '/staff-login'],
    ]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('tells the server which sign-in page it is and moves the person home', async () => {
    fakeServer(() => reply(200, SIGNED_IN));
    renderPage();

    await userEvent.type(
      await screen.findByLabelText('Email address'),
      'efua.owusu@claimtrack.demo',
    );
    await userEvent.type(screen.getByLabelText('Password'), 'Correct-pass-123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Admin home')).toBeInTheDocument();
    expect(loginBody()).toMatchObject({ email: 'efua.owusu@claimtrack.demo', portal: 'admin' });
  });

  it('shows the same vague message when the server refuses the sign-in', async () => {
    fakeServer(() =>
      reply(401, {
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      }),
    );
    renderPage();

    await userEvent.type(
      await screen.findByLabelText('Email address'),
      'efua.owusu@claimtrack.demo',
    );
    await userEvent.type(screen.getByLabelText('Password'), 'Correct-pass-123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
  });
});
