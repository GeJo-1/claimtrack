/**
 * ============================================================
 * FILE: client/src/pages/StartClaimPage.test.tsx
 * PURPOSE: Proves a customer can choose a claim type and start a draft.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the page with a fake server. Continue is disabled until
 *   a type is chosen; choosing one and pressing Continue creates the draft with that type and
 *   opens the wizard for the new draft.
 * RELATED REQUIREMENT: Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import StartClaimPage from './StartClaimPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const TYPES = {
  claimTypes: [
    {
      code: 'FIRE_PROPERTY',
      name: 'Fire and property',
      description: 'Fire damage.',
      icon: 'fire',
      requiredDocuments: [],
    },
    {
      code: 'THEFT_BURGLARY',
      name: 'Theft and burglary',
      description: null,
      icon: 'theft',
      requiredDocuments: [],
    },
  ],
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation((url, init) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/claim-types') return Promise.resolve(reply(200, TYPES));
    if (url === '/api/claims' && method === 'GET')
      return Promise.resolve(reply(200, { claims: [] }));
    if (url === '/api/claims' && method === 'POST') {
      return Promise.resolve(
        reply(201, {
          claim: {
            id: 'c1',
            status: 'DRAFT',
            wizardStep: 1,
            claimType: { code: 'FIRE_PROPERTY', name: 'Fire and property' },
          },
        }),
      );
    }
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
});

describe('StartClaimPage', () => {
  it('creates a draft of the chosen type and opens the wizard', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/claims/new']}>
          <Routes>
            <Route path="/claims/new" element={<StartClaimPage />} />
            <Route path="/claims/:id/edit" element={<p>Wizard opened</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );

    const fire = await screen.findByRole('radio', { name: /Fire and property/ });
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();

    await user.click(fire);
    expect(next).toBeEnabled();
    await user.click(next);

    expect(await screen.findByText('Wizard opened')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(
      ([url, init]) => url === '/api/claims' && init?.method === 'POST',
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ claimType: 'FIRE_PROPERTY' });
  });
});
