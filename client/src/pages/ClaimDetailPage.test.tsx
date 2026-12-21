/**
 * ============================================================
 * FILE: client/src/pages/ClaimDetailPage.test.tsx
 * PURPOSE: Proves the claim page shows the tracker, the timeline newest first, guards drafts, and
 *   lets a customer answer an officer's request for information.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the page with a fake server. For a claim waiting for the
 *   customer it checks the reference, the paused stage, the "Action needed" box with the
 *   officer's request and the timeline order, then sends a reply and checks that the box goes
 *   away once the claim is back in review. For a draft it checks that the wizard opens instead.
 * RELATED REQUIREMENT: Goal 1; Section 5.2, Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import ClaimDetailPage from './ClaimDetailPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Becomes true once the fake server has accepted a reply. */
let replied = false;

const OPEN_REQUEST = {
  id: 'ir1',
  message: 'Please send a photo of the burnt storeroom door.',
  requestedItems: ['Photo of the storeroom door'],
  replyByDate: '2026-12-28T00:00:00.000Z',
  createdAt: '2026-11-06T09:00:00.000Z',
};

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
    informationRequests: status === 'INFORMATION_REQUESTED' ? [OPEN_REQUEST] : [],
  };
}

function renderAt(status: string) {
  replied = false;
  fetchMock.mockImplementation((url, init) => {
    if (url === '/api/claims/b2')
      return Promise.resolve(reply(200, { claim: claim(replied ? 'UNDER_REVIEW' : status) }));
    if (url === '/api/claims/b2/documents') return Promise.resolve(reply(200, { documents: [] }));
    if (url === '/api/claims/b2/information-requests/ir1/respond' && init?.method === 'POST') {
      replied = true;
      return Promise.resolve(reply(200, { claim: { id: 'b2', status: 'UNDER_REVIEW' } }));
    }
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/claims/b2']}>
        <Routes>
          <Route path="/claims/:id" element={<ClaimDetailPage />} />
          <Route path="/claims/:id/edit" element={<p>Wizard opened</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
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

    const action = screen.getByRole('region', { name: 'Action needed' });
    expect(within(action).getByText(OPEN_REQUEST.message)).toBeInTheDocument();
    expect(within(action).getByText('Photo of the storeroom door')).toBeInTheDocument();

    const entries = within(screen.getByRole('list', { name: 'Claim timeline' })).getAllByRole(
      'listitem',
    );
    expect(entries[0]).toHaveTextContent('An officer asked for more information.');
    expect(entries[1]).toHaveTextContent('You submitted your claim.');
  });

  it('lets the customer reply, then moves on once the claim is back in review', async () => {
    renderAt('INFORMATION_REQUESTED');
    await screen.findByRole('region', { name: 'Action needed' });

    fireEvent.change(screen.getByLabelText('Your reply'), {
      target: { value: 'The photo is attached.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Action needed' })).not.toBeInTheDocument(),
    );
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(post?.[0]).toBe('/api/claims/b2/information-requests/ir1/respond');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000050' }),
    ).toBeInTheDocument();
  });

  it('shows no reply box for a claim that is not waiting for the customer', async () => {
    renderAt('UNDER_REVIEW');
    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000050' });
    expect(screen.queryByRole('region', { name: 'Action needed' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
  });

  it('sends a draft to the wizard instead', async () => {
    renderAt('DRAFT');
    expect(await screen.findByText('Wizard opened')).toBeInTheDocument();
  });
});
