/**
 * ============================================================
 * FILE: client/src/claims/StepReview.test.tsx
 * PURPOSE: Proves the review step warns about missing documents and will not submit without consent.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws step 4 with a fake server for a complete draft that has
 *   no documents yet. It checks the missing-document warning, that Submit without ticks sends
 *   nothing and shows the shared rule's messages, and that with both ticks the claim is submitted.
 * RELATED REQUIREMENT: Section 5.3, Act 843 (consent) and Section 9 (tests)
 * ============================================================
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import { StepReview } from './StepReview';
import type { DraftClaim } from './types';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CLAIM: DraftClaim = {
  id: 'c1',
  reference: null,
  status: 'DRAFT',
  wizardStep: 3,
  policyNumber: 'FIR-12345',
  incidentDate: '2026-11-18T00:00:00.000Z',
  incidentLocation: 'Madina, Accra',
  incidentDescription: 'A fire started in the storeroom overnight.',
  vehicleRegistration: null,
  estimatedLossGhs: '4500.00',
  claimType: { code: 'FIRE_PROPERTY', name: 'Fire and property', icon: 'fire' },
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation((url, init) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/claims/c1/documents' && method === 'GET')
      return Promise.resolve(reply(200, { documents: [] }));
    if (url === '/api/claim-types') {
      return Promise.resolve(
        reply(200, {
          claimTypes: [
            {
              code: 'FIRE_PROPERTY',
              name: 'Fire and property',
              description: null,
              icon: 'fire',
              requiredDocuments: [{ id: 'd1', name: 'Fire service report', isRequired: true }],
            },
          ],
        }),
      );
    }
    if (url === '/api/claims/c1/submit' && method === 'POST')
      return Promise.resolve(reply(200, { claim: { id: 'c1' } }));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
});

function renderStep(onSubmitted = vi.fn()) {
  render(
    <ToastProvider>
      <StepReview
        claim={CLAIM}
        typeCode="FIRE_PROPERTY"
        onBack={vi.fn()}
        onGoTo={vi.fn()}
        onSubmitted={onSubmitted}
      />
    </ToastProvider>,
  );
  return onSubmitted;
}

const submitCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/claims/c1/submit');

describe('StepReview', () => {
  it('warns about a missing required document but still allows submitting', async () => {
    renderStep();
    expect(
      await screen.findByText(/Fire service report\. You can still submit/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit my claim' })).toBeEnabled();
  });

  it('does not submit until both boxes are ticked', async () => {
    const user = userEvent.setup();
    renderStep();
    await screen.findByText(/You can still submit/);

    await user.click(screen.getByRole('button', { name: 'Submit my claim' }));
    expect(
      await screen.findByText('You must accept the privacy notice to submit your claim.'),
    ).toBeInTheDocument();
    expect(submitCalls()).toHaveLength(0);
  });

  it('submits once both boxes are ticked', async () => {
    const user = userEvent.setup();
    const onSubmitted = renderStep();
    await screen.findByText(/You can still submit/);

    await user.click(screen.getByRole('checkbox', { name: /accept the privacy notice/ }));
    await user.click(screen.getByRole('checkbox', { name: /information I have given is true/ }));
    await user.click(screen.getByRole('button', { name: 'Submit my claim' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(submitCalls()[0]?.[1]?.body))).toEqual({
      acceptPrivacyNotice: true,
      confirmTruthful: true,
    });
  });
});
