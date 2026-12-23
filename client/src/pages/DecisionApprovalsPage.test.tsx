/**
 * ============================================================
 * FILE: client/src/pages/DecisionApprovalsPage.test.tsx
 * PURPOSE: Proves the approvals page lists waiting recommendations and sends the supervisor to the claim.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: each waiting recommendation shows
 *   its claim, customer, recommendation in words, who made it and the reason, with a link to the claim; an
 *   empty list gets a calm message; a failed load offers "Try again"; a capped list says there are more.
 * RELATED REQUIREMENT: Section 5.3 and 7F (supervisor decisions); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApprovalItem, ApprovalsResponse } from '@/staff/types';
import DecisionApprovalsPage from './DecisionApprovalsPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function item(overrides: Partial<ApprovalItem> = {}): ApprovalItem {
  return {
    id: 'd1',
    recommendation: 'APPROVE',
    recommendationReason: 'All documents match the policy.',
    recommendedAt: '2026-12-20T09:00:00.000Z',
    waitingDays: 3,
    recommendedBy: { firstName: 'Kofi', lastName: 'Asante' },
    claim: {
      id: 'c1',
      reference: 'CLM-2026-000101',
      priority: 'HIGH',
      estimatedLossGhs: '4500.00',
      claimType: { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage', icon: 'motor' },
      customer: { firstName: 'Kojo', lastName: 'Appiah' },
      assignedOfficer: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' },
    },
    ...overrides,
  };
}

function serve(body: ApprovalsResponse) {
  fetchMock.mockImplementation((url) =>
    Promise.resolve(
      url === '/api/staff/approvals'
        ? reply(200, body)
        : reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }),
    ),
  );
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <DecisionApprovalsPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('DecisionApprovalsPage', () => {
  it('lists each waiting recommendation with its facts and a link to the claim', async () => {
    serve({
      total: 2,
      approvals: [
        item(),
        item({
          id: 'd2',
          recommendation: 'DECLINE',
          recommendationReason: 'The policy had lapsed.',
          waitingDays: 0,
          claim: { ...item().claim, id: 'c2', reference: 'CLM-2026-000102' },
        }),
      ],
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Decision approvals' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 recommendations are waiting')).toBeInTheDocument();
    expect(screen.getByText('Recommends approval')).toBeInTheDocument();
    expect(screen.getByText('Recommends decline')).toBeInTheDocument();
    expect(screen.getByText('All documents match the policy.')).toBeInTheDocument();
    expect(screen.getByText('3 days')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review and decide CLM-2026-000101' })).toHaveAttribute(
      'href',
      '/staff/claims/c1',
    );
  });

  it('says calmly when nothing is waiting', async () => {
    serve({ total: 0, approvals: [] });
    renderPage();
    expect(await screen.findByText('Nothing is waiting for your decision')).toBeInTheDocument();
    expect(screen.getByText('Nothing is waiting')).toBeInTheDocument();
  });

  it('says when the list is capped and more are waiting', async () => {
    serve({ total: 120, approvals: [item()] });
    renderPage();
    expect(await screen.findByText(/Showing the 1 longest waits of 120/)).toBeInTheDocument();
  });

  it('offers to try again when the list cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, { total: 1, approvals: [item()] }));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Review and decide CLM-2026-000101' }),
      ).toBeInTheDocument(),
    );
  });
});
