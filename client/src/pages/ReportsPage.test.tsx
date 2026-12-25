/**
 * ============================================================
 * FILE: client/src/pages/ReportsPage.test.tsx
 * PURPOSE: Proves the reports page shows the dashboard's own figures, offers both downloads and prints cleanly.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: the printable summary shows
 *   the figures from the dashboard answer in labelled tables; the two CSV links point at the right files;
 *   the print button opens the browser's print window; a print-only style is present; the page says what it
 *   does NOT show (savings, time saved, forecasts); and a failed load offers to try again.
 * RELATED REQUIREMENT: Section 5.5 (reports and exports, honest labels); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DashboardData } from '@/manage/types';
import ReportsPage from './ReportsPage';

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
    newThisWeek: 2,
    avgOpenAgeDays: 7.8,
    unassigned: 2,
    awaitingDecision: 1,
    waitingOnCustomer: 1,
    atRisk: 3,
  },
  sla: { green: 1, amber: 1, red: 1, overdue: 1 },
  byStatus: [
    { status: 'SUBMITTED', count: 2 },
    { status: 'CLOSED', count: 3 },
  ],
  byType: [{ code: 'FIRE', name: 'Fire', count: 4 }],
  receivedByDay: [],
  ageing: [{ key: '0-3', label: '0 to 3 days', count: 2 }],
  workload: {
    people: [{ id: 'o1', name: 'Kofi Asante', role: 'CLAIMS_OFFICER', openClaims: 2 }],
    unassigned: 2,
  },
  attention: {
    rules: { unassignedDays: 2, stalledDays: 7, highPriorityDays: 3 },
    total: 0,
    claims: [],
  },
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );

/** The value shown in the row of a table, found by the table's caption and the row's label. */
const cell = (caption: string, label: string) =>
  within(screen.getByRole('table', { name: caption })).getByRole('row', {
    name: new RegExp(label),
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  auth.role = 'SUPERVISOR';
});

describe('ReportsPage', () => {
  it('shows the dashboard figures in labelled tables', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply(200, DATA)));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'ClaimTrack management summary' });

    expect(screen.getByText(/Prototype: synthetic data only/)).toBeInTheDocument();
    expect(screen.getByText(/for Supervisor/)).toBeInTheDocument();
    expect(cell('Headline figures', 'Submitted claims')).toHaveTextContent('7');
    expect(cell('Headline figures', 'Average age of open claims')).toHaveTextContent('7.8');
    expect(cell('Headline figures', 'At risk of a NIC deadline')).toHaveTextContent('3');
    expect(cell('NIC deadlines running', 'Overdue')).toHaveTextContent('1');
    expect(cell('Claims by status', 'Closed')).toHaveTextContent('3');
    expect(cell('Claims by type', 'Fire')).toHaveTextContent('4');
    expect(cell('Open claims per person', 'Kofi Asante \\(Claims Officer\\)')).toHaveTextContent(
      '2',
    );
    expect(cell('Open claims per person', 'Unassigned')).toHaveTextContent('2');
  });

  it('offers both downloads and says what the report does not show', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply(200, DATA)));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'ClaimTrack management summary' });

    expect(screen.getByRole('link', { name: 'Claims register (CSV)' })).toHaveAttribute(
      'href',
      '/api/staff/reports/claims.csv',
    );
    expect(screen.getByRole('link', { name: 'Audit log (CSV)' })).toHaveAttribute(
      'href',
      '/api/audit/export',
    );
    expect(
      screen.getByText(/Nothing here shows savings, time saved or forecasts/),
    ).toBeInTheDocument();
  });

  it('opens the print window and carries a print-only style', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply(200, DATA)));
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { container } = renderPage();
    await screen.findByRole('heading', { level: 2, name: 'ClaimTrack management summary' });

    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(container.querySelector('style')?.textContent).toContain('@media print');
    print.mockRestore();
  });

  it('offers to try again when the figures cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, DATA));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByText('ClaimTrack management summary')).toBeInTheDocument(),
    );
  });
});
