/**
 * ============================================================
 * FILE: client/src/pages/LandingPage.test.tsx
 * PURPOSE: Proves the landing page tells the truth and adapts to the visitor.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server. It checks that the main
 *   heading shows, that claim types come from the server, that visitors are offered sign-in and
 *   registration, and that a signed-in person is offered a link to their workspace instead.
 *   (The 3D hero is replaced by a stand-in: it needs a real graphics card.)
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import LandingPage from './LandingPage';

vi.mock('@/components/hero/Hero3D', async () => {
  const { createElement } = await import('react');
  return { Hero3D: () => createElement('div', { 'data-testid': 'hero-visual' }) };
});

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

const CLAIM_TYPES = {
  claimTypes: [
    {
      code: 'MOTOR_OWN_DAMAGE',
      name: 'Motor: own damage',
      description: 'Damage to your own vehicle.',
      icon: 'motor',
      requiredDocuments: [{ id: 'd1', name: 'Police report', isRequired: true }],
    },
    {
      code: 'FIRE_PROPERTY',
      name: 'Fire and property',
      description: null,
      icon: 'fire',
      requiredDocuments: [],
    },
  ],
};

function fakeServer(signedIn: boolean): void {
  fetchMock.mockImplementation((url: string) => {
    if (url === '/api/auth/me') {
      return Promise.resolve(
        signedIn
          ? reply(200, {
              user: {
                id: 'u1',
                email: 'kojo.appiah@claimtrack.demo',
                firstName: 'Kojo',
                lastName: 'Appiah',
                role: 'CUSTOMER',
              },
              csrfToken: 't',
            })
          : reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } }),
      );
    }
    if (url === '/api/claim-types') return Promise.resolve(reply(200, CLAIM_TYPES));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

function renderLanding() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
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

describe('the landing page', () => {
  it('shows the tagline and the claim types from the server', async () => {
    fakeServer(false);
    renderLanding();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Claims you can actually follow.' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Motor: own damage')).toBeInTheDocument();
    expect(screen.getByText('Fire and property')).toBeInTheDocument();
    expect(screen.getByTestId('hero-visual')).toBeInTheDocument();
  });

  it('offers visitors a way to start and to sign in', async () => {
    fakeServer(false);
    renderLanding();

    const start = await screen.findByRole('link', { name: 'Start a claim' });
    expect(start).toHaveAttribute('href', '/register');
    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0);
  });

  it('offers a signed-in customer a link to their claims instead', async () => {
    fakeServer(true);
    renderLanding();

    const mine = await screen.findByRole('link', { name: 'Go to my claims' });
    expect(mine).toHaveAttribute('href', '/claims');
    expect(screen.queryByRole('link', { name: 'Start a claim' })).not.toBeInTheDocument();
  });
});
