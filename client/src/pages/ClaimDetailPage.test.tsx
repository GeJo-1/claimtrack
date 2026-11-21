/**
 * ============================================================
 * FILE: client/src/pages/ClaimDetailPage.test.tsx
 * PURPOSE: Proves the claim page shows the tracker, the timeline newest first, and guards drafts.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the page with a fake server. For a claim waiting for the
 *   customer it checks the reference, the paused stage, the "Action needed" notice and the
 *   timeline order. For a draft it checks that the wizard opens instead.
 * RELATED REQUIREMENT: Goal 1; Section 5.2 and Section 9 (tests)
 * ============================================================
 */

import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ClaimDetailPage from './ClaimDetailPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function claim(status: string) {
  return {
    id: 'b2',
    reference: status === 'DRAFT' ? null : 'CLM-2026-000050',
    status,
    wizardStep: 3,
    policyNumber: 'FIR-12345',
    incidentDate: '2026-11-01T00:00:00.000Z',
    incidentLocation: 'Madina, Accra',
    incidentDescription: 'A fire started in the storeroom overnight.',
    vehicleRegistration: null,
    estimatedLossGhs: '4500.00',
    createdAt: '2026-11-03T09:00:00.000Z',
    submittedAt: '2026-11-04T09:00:00.000Z',
    statusChangedAt: '2026-11-06T09:00:00.000Z',
    claimType: { code: 'FIRE_PROPERTY', name: 'Fire and property', icon: 'fire' },
    events: [
      {
        type: 'SUBMITTED',
        message: 'You submitted your claim.',
        fromStatus: null,
        toStatus: 'SUBMITTED',
        createdAt: '2026-11-04T09:00:00.000Z',
      },
      {
        type: 'INFO_REQUESTED',
        message: 'An officer asked for more information.',
        fromStatus: 'UNDER_REVIEW',
        toStatus: 'INFORMATION_REQUESTED',
        createdAt: '2026-11-06T09:00:00.000Z',
      },
    ],
  };
}

function renderAt(status: string) {
  fetchMock.mockImplementation((url) => {
    if (url === '/api/claims/b2') return Promise.resolve(reply(200, { claim: claim(status) }));
    if (url === '/api/claims/b2/documents') return Promise.resolve(reply(200, { documents: [] }));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
  return render(
    <MemoryRouter initialEntries={['/claims/b2']}>
      <Routes>
        <Route path="/claims/:id" element={<ClaimDetailPage />} />
        <Route path="/claims/:id/edit" element={<p>Wizard opened</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('ClaimDetailPage', () => {
  it('shows a claim that is waiting for the customer', async () => {
    const { container } = renderAt('INFORMATION_REQUESTED');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000050' }),
    ).toBeInTheDocument();
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Under review');
    expect(screen.getByRole('region', { name: 'Action needed' })).toBeInTheDocument();

    const entries = within(screen.getByRole('list', { name: 'Claim timeline' })).getAllByRole(
      'listitem',
    );
    expect(entries[0]).toHaveTextContent('An officer asked for more information.');
    expect(entries[1]).toHaveTextContent('You submitted your claim.');
  });

  it('sends a draft to the wizard instead', async () => {
    renderAt('DRAFT');
    expect(await screen.findByText('Wizard opened')).toBeInTheDocument();
  });
});
