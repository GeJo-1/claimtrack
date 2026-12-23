/**
 * ============================================================
 * FILE: client/src/pages/AssignmentBoardPage.test.tsx
 * PURPOSE: Proves the assignment board sorts claims into the right columns and hands claims on correctly.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the board with a fake server and checks: an unassigned claim sits in the
 *   "Unassigned" column and an assigned one under its officer; choosing a person sends the right request and
 *   then reloads; a refusal from the server is shown and the board still reloads; a claim held by someone not in
 *   the active list still gets a column; a capped list says there are more.
 * RELATED REQUIREMENT: Section 5.3 (supervisor assigns claims); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import type { OfficerInfo, QueueClaim, QueueResponse } from '@/staff/types';
import AssignmentBoardPage from './AssignmentBoardPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const OFFICERS: OfficerInfo[] = [
  { id: 'o1', firstName: 'Kofi', lastName: 'Asante', role: 'CLAIMS_OFFICER', openClaims: 1 },
  { id: 'o2', firstName: 'Ama', lastName: 'Mensah', role: 'CLAIMS_OFFICER', openClaims: 0 },
];

function claim(overrides: Partial<QueueClaim> = {}): QueueClaim {
  return {
    id: 'c1',
    reference: 'CLM-2026-000101',
    status: 'SUBMITTED',
    priority: 'NORMAL',
    submittedAt: '2026-12-20T09:00:00.000Z',
    statusChangedAt: '2026-12-20T09:00:00.000Z',
    ageDays: 3,
    estimatedLossGhs: '1200.00',
    claimType: { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage', icon: 'motor' },
    customer: { firstName: 'Kojo', lastName: 'Appiah' },
    assignedOfficer: null,
    ...overrides,
  };
}

const TOTALS = { all: 2, unassigned: 1, mine: 0, byStatus: {} };

function serve(claims: QueueClaim[], total = claims.length, assignStatus = 200) {
  fetchMock.mockImplementation((url, init) => {
    if (url.startsWith('/api/staff/claims?'))
      return Promise.resolve(
        reply(200, {
          claims,
          total,
          page: 1,
          pageSize: 100,
          totals: TOTALS,
        } satisfies QueueResponse),
      );
    if (url === '/api/staff/officers') return Promise.resolve(reply(200, { officers: OFFICERS }));
    if (url.endsWith('/assign') && init?.method === 'POST')
      return Promise.resolve(
        assignStatus === 200
          ? reply(200, { claim: { id: 'c1' } })
          : reply(409, { error: { code: 'CONFLICT', message: 'That claim is already finished.' } }),
      );
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <AssignmentBoardPage />
      </ToastProvider>
    </MemoryRouter>,
  );

const assignCalls = () => fetchMock.mock.calls.filter(([url]) => url.endsWith('/assign'));
const listLoads = () =>
  fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/staff/claims?'));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('AssignmentBoardPage', () => {
  it('puts claims in the Unassigned column or under the officer who holds them', async () => {
    serve([
      claim(),
      claim({
        id: 'c2',
        reference: 'CLM-2026-000102',
        assignedOfficer: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' },
      }),
    ]);
    renderPage();

    const unassigned = (await screen.findByRole('heading', { name: 'Unassigned' })).closest(
      'section',
    );
    const kofi = screen.getByRole('heading', { name: 'Kofi Asante' }).closest('section');
    const ama = screen.getByRole('heading', { name: 'Ama Mensah' }).closest('section');
    expect(unassigned).not.toBeNull();
    expect(within(unassigned as HTMLElement).getByText('CLM-2026-000101')).toBeInTheDocument();
    expect(within(kofi as HTMLElement).getByText('CLM-2026-000102')).toBeInTheDocument();
    expect(within(ama as HTMLElement).getByText('No open claims')).toBeInTheDocument();
  });

  it('sends the claim to the chosen person, then reloads the board', async () => {
    serve([claim()]);
    renderPage();
    await screen.findByText('CLM-2026-000101');
    const before = listLoads().length;

    fireEvent.click(screen.getByRole('combobox', { name: 'Give to' }));
    fireEvent.click(screen.getByRole('option', { name: 'Ama Mensah (0 open)' }));

    await waitFor(() => expect(assignCalls()).toHaveLength(1));
    expect(assignCalls()[0]?.[0]).toBe('/api/staff/claims/c1/assign');
    expect(JSON.parse(String(assignCalls()[0]?.[1]?.body))).toEqual({ officerId: 'o2' });
    await waitFor(() => expect(listLoads().length).toBeGreaterThan(before));
    expect(
      await screen.findByText('CLM-2026-000101 now belongs to Ama Mensah.'),
    ).toBeInTheDocument();
  });

  it("shows the server's reason when a hand-over is refused, and still reloads", async () => {
    serve([claim()], 1, 409);
    renderPage();
    await screen.findByText('CLM-2026-000101');
    const before = listLoads().length;

    fireEvent.click(screen.getByRole('combobox', { name: 'Give to' }));
    fireEvent.click(screen.getByRole('option', { name: 'Kofi Asante (1 open)' }));

    expect(await screen.findByText('That claim is already finished.')).toBeInTheDocument();
    await waitFor(() => expect(listLoads().length).toBeGreaterThan(before));
  });

  it('does not offer the current holder as a choice when moving a claim', async () => {
    serve([claim({ assignedOfficer: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' } })]);
    renderPage();
    await screen.findByText('CLM-2026-000101');

    fireEvent.click(screen.getByRole('combobox', { name: 'Move to' }));
    expect(screen.getByRole('option', { name: 'Ama Mensah (0 open)' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Kofi Asante \(/ })).not.toBeInTheDocument();
  });

  it('gives a column to a holder who is not in the active list', async () => {
    serve([claim({ assignedOfficer: { id: 'gone', firstName: 'Yaa', lastName: 'Boateng' } })]);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Yaa Boateng' })).toBeInTheDocument();
    expect(screen.getByText('Not an active officer')).toBeInTheDocument();
  });

  it('says when more open claims exist than the board shows', async () => {
    serve([claim()], 140);
    renderPage();
    expect(await screen.findByText(/Showing the 1 oldest of 140 open claims/)).toBeInTheDocument();
  });
});
