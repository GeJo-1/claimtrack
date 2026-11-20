/**
 * ============================================================
 * FILE: client/src/pages/LoginPage.test.tsx
 * PURPOSE: Proves the sign-in page behaves: it checks answers first, shows the server's vague
 *   message for wrong details, and moves on after a successful sign-in.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the real page with the real sign-in state, but a fake
 *   server answers the network calls. Then it types like a person and checks the screen.
 * RELATED REQUIREMENT: Section 5.1 (login); Goal 2 (accessible forms); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { GuestOnly } from '@/auth/RouteGuards';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import LoginPage from './LoginPage';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();
const loginCalls = () => fetchMock.mock.calls.filter((call) => call[0] === '/api/auth/login');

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

function renderLogin() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
            <Route path="/claims" element={<p>Customer home</p>} />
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

describe('the sign-in page', () => {
  it('asks for the missing answers without calling the server', async () => {
    fakeServer(() => reply(200, {}));
    renderLogin();
    await screen.findByLabelText('Email address');

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
    expect(loginCalls()).toHaveLength(0);
  });

  it('shows the server vague message for wrong details', async () => {
    fakeServer(() =>
      reply(401, {
        error: { code: 'INVALID_CREDENTIALS', message: 'The email or password is not right.' },
      }),
    );
    renderLogin();

    await userEvent.type(
      await screen.findByLabelText('Email address'),
      'kojo.appiah@claimtrack.demo',
    );
    await userEvent.type(screen.getByLabelText('Password'), 'Wrong-pass-123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('The email or password is not right.')).toBeInTheDocument();
    expect(loginCalls()).toHaveLength(1);
  });

  it('moves a customer to their claims page after signing in', async () => {
    fakeServer(() =>
      reply(200, {
        user: {
          id: 'u1',
          email: 'kojo.appiah@claimtrack.demo',
          firstName: 'Kojo',
          lastName: 'Appiah',
          role: 'CUSTOMER',
        },
        csrfToken: 'token-123',
      }),
    );
    renderLogin();

    await userEvent.type(
      await screen.findByLabelText('Email address'),
      'kojo.appiah@claimtrack.demo',
    );
    await userEvent.type(screen.getByLabelText('Password'), 'Correct-pass-123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Customer home')).toBeInTheDocument();
  });
});
