/**
 * ============================================================
 * FILE: client/src/pages/MyClaimsPage.test.tsx
 * PURPOSE: Proves the claims page puts waiting claims first, links correctly and filters.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the page with a fake server holding a draft, a claim
 *   waiting for the customer and a claim under review. It checks the order, where each card
 *   leads, the "Action needed" wording, and the Drafts filter.
 * RELATED REQUIREMENT: Goal 1; Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import MyClaimsPage from './MyClaimsPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const FIRE = { code: 'FIRE_PROPERTY', name: 'Fire and property', icon: 'fire' };

const CLAIMS = {
  claims: [
    {
      id: 'c3',
      reference: 'CLM-2026-000031',
      status: 'UNDER_REVIEW',
      wizardStep: 3,
      createdAt: '2026-11-01T09:00:00.000Z',
      submittedAt: '2026-11-02T09:00:00.000Z',
      claimType: FIRE,
    },
    {
      id: 'a1',
      reference: null,
      status: 'DRAFT',
      wizardStep: 2,
      createdAt: '2026-11-10T09:00:00.000Z',
      claimType: FIRE,
    },
    {
      id: 'b2',
      reference: 'CLM-2026-000050',
      status: 'INFORMATION_REQUESTED',
      wizardStep: 3,
      createdAt: '2026-11-03T09:00:00.000Z',
      submittedAt: '2026-11-04T09:00:00.000Z',
      claimType: FIRE,
    },
  ],
};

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
    if (url === '/api/claims') return Promise.resolve(reply(200, CLAIMS));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
});

function renderPage() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>
          <MyClaimsPage />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('MyClaimsPage', () => {
  it('lists the claim waiting for the customer first and says why', async () => {
    renderPage();
    const first = (await screen.findAllByRole('listitem'))[0];
    expect(first).toHaveTextContent('CLM-2026-000050');
    expect(first).toHaveTextContent('Action needed');
  });

  it('opens drafts in the wizard and other claims on their own page', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'Unfinished draft' })).toHaveAttribute(
      'href',
      '/claims/a1/edit',
    );
    expect(screen.getByRole('link', { name: 'CLM-2026-000050' })).toHaveAttribute(
      'href',
      '/claims/b2',
    );
    expect(screen.getByRole('link', { name: 'Start a claim' })).toHaveAttribute(
      'href',
      '/claims/new',
    );
  });

  it('filters to drafts', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('link', { name: 'CLM-2026-000050' });

    await user.click(screen.getByRole('button', { name: /Drafts/ }));

    expect(screen.getByRole('link', { name: 'Unfinished draft' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CLM-2026-000050' })).not.toBeInTheDocument();
  });
});
