/**
 * ============================================================
 * FILE: client/src/pages/ManagementDashboardPage.test.tsx
 * PURPOSE: Proves the management dashboard shows the server's figures honestly and links only where allowed.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: the headline figures carry honest
 *   labels; the status, type and workload charts show each label with its number; "needs attention" gives the
 *   reason for every claim and states the rules; a supervisor gets links into the queue and claims while an
 *   administrator sees the same figures without links; an empty system and a failed load are handled kindly.
 * RELATED REQUIREMENT: Section 5.5 (management dashboard); Section 9 (tests)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS } from '@claimtrack/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardData } from '@/manage/types';
import ManagementDashboardPage from './ManagementDashboardPage';

// The page only needs to know the signed-in person's role.
const auth = vi.hoisted(() => ({ role: 'SUPERVISOR' as 'SUPERVISOR' | 'ADMIN' }));
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => ({ user: { role: auth.role } }) }));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const DATA: DashboardData = {
  generatedAt: '2026-12-23T12:00:00.000Z',
  kpis: {
    total: 7,
    open: 5,
    newThisWeek: 4,
    avgOpenAgeDays: 7.8,
    unassigned: 2,
    awaitingDecision: 1,
    waitingOnCustomer: 1,
    atRisk: 3,
  },
  sla: { green: 1, amber: 1, red: 1, overdue: 1 },
  byStatus: [
    { status: 'SUBMITTED', count: 2 },
    { status: 'UNDER_REVIEW', count: 1 },
    { status: 'DECISION_PENDING', count: 1 },
    { status: 'CLOSED', count: 3 },
  ],
  byType: [
    { code: 'FIRE', name: 'Fire', count: 4 },
    { code: 'THEFT', name: 'Theft', count: 3 },
  ],
  receivedByDay: Array.from({ length: 30 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 10, 24 + index)).toISOString().slice(0, 10),
    count: index === 29 ? 2 : 0,
  })),
  ageing: [
    { key: '0-3', label: '0 to 3 days', count: 2 },
    { key: '4-7', label: '4 to 7 days', count: 1 },
    { key: '8-14', label: '8 to 14 days', count: 1 },
    { key: '15+', label: '15 days or more', count: 1 },
  ],
  workload: {
    people: [
      { id: 'o1', name: 'Kofi Asante', role: 'CLAIMS_OFFICER', openClaims: 2 },
      { id: 'o2', name: 'Ama Mensah', role: 'SUPERVISOR', openClaims: 1 },
    ],
    unassigned: 2,
  },
  attention: {
    rules: { unassignedDays: 2, stalledDays: 7, highPriorityDays: 3 },
    total: 3,
    claims: [
      {
        id: 'c2',
        reference: 'CLM-2026-000102',
        status: 'UNDER_REVIEW',
        priority: 'NORMAL',
        typeName: 'Motor: own damage',
        ageDays: 10,
        assignedTo: 'Kofi Asante',
        reasons: ['No movement for 8 days'],
      },
      {
        id: 'c7',
        reference: 'CLM-2026-000107',
        status: 'SUBMITTED',
        priority: 'HIGH',
        typeName: 'Fire',
        ageDays: 3,
        assignedTo: null,
        reasons: ['Unassigned for 3 days', 'High priority, 3 days old'],
      },
    ],
  },
};

function serve(body: DashboardData) {
  fetchMock.mockImplementation(() => Promise.resolve(reply(200, body)));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <ManagementDashboardPage />
    </MemoryRouter>,
  );

const region = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  auth.role = 'SUPERVISOR';
});

describe('ManagementDashboardPage', () => {
  it('shows the headline figures with honest labels', async () => {
    serve(DATA);
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    const figures = region('Headline figures');
    expect(within(figures).getByText('Submitted claims')).toBeInTheDocument();
    expect(within(figures).getByText('Average age of open claims')).toBeInTheDocument();
    expect(within(figures).getByText('Days since submission')).toBeInTheDocument();
    expect(within(figures).getAllByText('7.8').length).toBeGreaterThan(0);
    expect(within(figures).getAllByText('7').length).toBeGreaterThan(0); // total claims
    expect(within(figures).getByText('At risk of a NIC deadline')).toBeInTheDocument();
    // Nothing is called "savings" or "time saved".
    expect(screen.queryByText(/saved|savings/i)).not.toBeInTheDocument();
  });

  it('writes each chart label beside its number', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    const status = within(region('Claims by status'));
    expect(status.getByText(CLAIM_STATUS_LABELS.SUBMITTED)).toBeInTheDocument();
    expect(status.getByText(CLAIM_STATUS_LABELS.CLOSED).nextSibling).toHaveTextContent('3');

    const type = within(region('Claims by type'));
    expect(type.getByText('Fire').nextSibling).toHaveTextContent('4');

    const workload = within(region('Open claims per person'));
    expect(workload.getByText('Kofi Asante').nextSibling).toHaveTextContent('2');
    expect(workload.getByText('Unassigned').nextSibling).toHaveTextContent('2');

    expect(within(region('Age of open claims')).getByText('15 days or more')).toBeInTheDocument();

    const nic = within(region('NIC deadlines'));
    expect(nic.getByText('On track').nextSibling).toHaveTextContent('1');
    expect(nic.getByText('Overdue').nextSibling).toHaveTextContent('1');
    expect(nic.getByRole('link', { name: 'Open the SLA monitor' })).toHaveAttribute(
      'href',
      '/manage/sla',
    );
    expect(
      screen.getByRole('img', {
        name: /Claims received per day over the last 30 days: 2 in total/,
      }),
    ).toBeInTheDocument();
  });

  it('says why each claim needs attention and states the rules', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    const attention = within(region('Needs attention'));
    expect(attention.getByText('No movement for 8 days')).toBeInTheDocument();
    expect(attention.getByText('Unassigned for 3 days')).toBeInTheDocument();
    expect(attention.getByText('High priority, 3 days old')).toBeInTheDocument();
    expect(attention.getByText(/Showing 2 of 3 claims, oldest first/)).toBeInTheDocument();
    expect(attention.getByText(/nobody has it for 2 days or more/)).toBeInTheDocument();
  });

  it('gives a supervisor links into the queue and the claims', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    expect(screen.getByRole('link', { name: 'Open claims' })).toHaveAttribute(
      'href',
      '/staff/claims?scope=open',
    );
    expect(screen.getByRole('link', { name: 'Awaiting a decision' })).toHaveAttribute(
      'href',
      '/staff/approvals',
    );
    expect(screen.getByRole('link', { name: 'At risk of a NIC deadline' })).toHaveAttribute(
      'href',
      '/manage/sla',
    );
    expect(screen.getByRole('link', { name: 'CLM-2026-000102' })).toHaveAttribute(
      'href',
      '/staff/claims/c2',
    );
  });

  it('shows an administrator the same figures with no links into claims', async () => {
    auth.role = 'ADMIN';
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });

    expect(screen.getByText('Open claims')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open claims' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CLM-2026-000102' })).not.toBeInTheDocument();
    expect(screen.getByText('CLM-2026-000102')).toBeInTheDocument();
  });

  it('says so when no claims exist yet', async () => {
    serve({ ...DATA, kpis: { ...DATA.kpis, total: 0, open: 0 } });
    renderPage();
    expect(await screen.findByText('No claims have been submitted yet')).toBeInTheDocument();
  });

  it('offers to try again when the figures cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, DATA));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Submitted claims')).toBeInTheDocument());
  });
});
