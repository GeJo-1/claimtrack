/**
 * ============================================================
 * FILE: client/src/claims/StepIncident.test.tsx
 * PURPOSE: Proves step 2 checks answers, saves them, and only moves on after a good save.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the step with a fake server. A blank form shows the
 *   shared rules' messages and sends nothing. A valid form sends the answers to the right
 *   address, then moves on. The incident date is chosen the way a customer does it: open
 *   ClaimTrack's calendar and press "Today".
 * RELATED REQUIREMENT: Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StepIncident } from './StepIncident';
import type { DraftClaim } from './types';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CLAIM: DraftClaim = {
  id: 'c1',
  reference: null,
  status: 'DRAFT',
  wizardStep: 1,
  policyNumber: null,
  incidentDate: null,
  incidentLocation: null,
  incidentDescription: null,
  vehicleRegistration: null,
  estimatedLossGhs: null,
  claimType: { code: 'FIRE_PROPERTY', name: 'Fire and property', icon: 'fire' },
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('StepIncident', () => {
  it('shows the rules and sends nothing when the form is blank', async () => {
    const onNext = vi.fn();
    render(<StepIncident claim={CLAIM} onSaved={vi.fn()} onBack={vi.fn()} onNext={onNext} />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Save and continue' }));

    expect(await screen.findByText(/Enter your policy number/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('saves a valid step, then moves on', async () => {
    fetchMock.mockResolvedValue(reply(200, { claim: { id: 'c1', wizardStep: 2 } }));
    const onSaved = vi.fn();
    const onNext = vi.fn();
    const user = userEvent.setup();
    render(<StepIncident claim={CLAIM} onSaved={onSaved} onBack={vi.fn()} onNext={onNext} />);

    await user.type(screen.getByLabelText('Policy number'), 'FIR-12345');
    // The date is chosen in ClaimTrack's own calendar: open it, then press "Today".
    await user.click(screen.getByRole('button', { name: 'Date of the incident' }));
    await user.click(screen.getByRole('button', { name: 'Today' }));
    await user.type(screen.getByLabelText('Where did it happen?'), 'Madina, Accra');
    await user.click(screen.getByRole('button', { name: 'Save and continue' }));

    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1));
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/claims/c1/incident');
    expect(call?.[1]?.method).toBe('PUT');
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ policyNumber: 'FIR-12345', wizardStep: 2 }),
    );
  });

  it('shows the chosen day in words in the date box', async () => {
    const user = userEvent.setup();
    render(<StepIncident claim={CLAIM} onSaved={vi.fn()} onBack={vi.fn()} onNext={vi.fn()} />);

    const box = screen.getByRole('button', { name: 'Date of the incident' });
    expect(box).toHaveTextContent('Choose a date');
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(box).not.toHaveTextContent('Choose a date');
  });
});
