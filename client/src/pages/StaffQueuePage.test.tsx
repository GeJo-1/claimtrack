/**
 * ============================================================
 * FILE: client/src/pages/StaffQueuePage.test.tsx
 * PURPOSE: Proves the staff queue draws the claims, sends the right filters to the server, sorts
 *   from the column headings and lets an officer take an unassigned claim.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and a pretend web address.
 *   It checks that the filter in the address reaches the server, the rows show the right words
 *   and actions, a column heading asks for a new sort, and "Take" posts to the right address and
 *   then asks for a fresh list.
 * RELATED REQUIREMENT: Section 5.3 (queue) and Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import StaffQueuePage from './StaffQueuePage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CLAIMS = [
  {
    id: 'c1',
    reference: 'CLM-2026-000101',
    status: 'SUBMITTED',
    priority: 'HIGH',
    submittedAt: '2026-12-10T09:00:00.000Z',
    statusChangedAt: '2026-12-10T09:00:00.000Z',
    ageDays: 11,
    estimatedLossGhs: '4500.00',
    claimType: { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage', icon: 'motor' },
    customer: { firstName: 'Kojo', lastName: 'Appiah' },
    assignedOfficer: null,
  },
  {
    id: 'c2',
    reference: 'CLM-2026-000102',
    status: 'UNDER_REVIEW',
    priority: 'NORMAL',
    submittedAt: '2026-12-18T09:00:00.000Z',
    statusChangedAt: '2026-12-19T09:00:00.000Z',
    ageDays: 3,
    estimatedLossGhs: null,
    claimType: { code: 'FIRE_PROPERTY', name: 'Fire and property', icon: 'fire' },
    customer: { firstName: 'Ama', lastName: 'Mensah' },
    assignedOfficer: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' },
  },
];

const TOTALS = {
  all: 2,
  unassigned: 1,
  mine: 0,
  byStatus: { SUBMITTED: 1, UNDER_REVIEW: 1 },
};

function serve() {
  fetchMock.mockImplementation((url, init) => {
    if (url.startsWith('/api/staff/claims/c1/take') && init?.method === 'POST')
      return Promise.resolve(reply(200, { claim: { id: 'c1' } }));
    if (url.startsWith('/api/staff/claims?'))
      return Promise.resolve(
        reply(200, { claims: CLAIMS, total: 2, page: 1, pageSize: 25, totals: TOTALS }),
      );
    if (url === '/api/staff/officers')
      return Promise.resolve(
        reply(200, {
          officers: [
            {
              id: 'o1',
              firstName: 'Kofi',
              lastName: 'Asante',
              role: 'CLAIMS_OFFICER',
              openClaims: 4,
            },
          ],
        }),
      );
    if (url === '/api/claim-types')
      return Promise.resolve(
        reply(200, {
          claimTypes: [
            {
              code: 'MOTOR_OWN_DAMAGE',
              name: 'Motor: own damage',
              description: null,
              icon: 'motor',
              requiredDocuments: [],
            },
          ],
        }),
      );
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

const queueUrls = () =>
  fetchMock.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/staff/claims?'));

function renderQueue(address = '/staff/claims') {
  serve();
  return render(
    <MemoryRouter initialEntries={[address]}>
      <ToastProvider>
        <StaffQueuePage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('StaffQueuePage', () => {
  it('lists the claims with their words and the right action for each', async () => {
    renderQueue();

    const first = await screen.findByRole('link', { name: 'CLM-2026-000101' });
    expect(first).toHaveAttribute('href', '/staff/claims/c1');

    const rows = screen.getAllByRole('row');
    // Row 0 is the heading row; then one row per claim.
    expect(rows).toHaveLength(3);
    const unassignedRow = within(rows[1] as HTMLElement);
    expect(unassignedRow.getByText('Kojo Appiah')).toBeInTheDocument();
    expect(unassignedRow.getByText('Unassigned')).toBeInTheDocument();
    expect(unassignedRow.getByText('High')).toBeInTheDocument();
    expect(unassignedRow.getByText('11 days')).toBeInTheDocument();
    expect(unassignedRow.getByRole('button', { name: 'Take CLM-2026-000101' })).toBeInTheDocument();

    const assignedRow = within(rows[2] as HTMLElement);
    expect(assignedRow.getByText('Kofi Asante')).toBeInTheDocument();
    expect(assignedRow.getByRole('link', { name: 'Open CLM-2026-000102' })).toBeInTheDocument();
    expect(assignedRow.queryByRole('button', { name: /^Take/ })).not.toBeInTheDocument();

    expect(await screen.findByText('Showing 1 to 2 of 2 claims')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unassigned (1)' })).toBeInTheDocument();
  });

  it('sends the filters in the web address to the server', async () => {
    renderQueue('/staff/claims?status=UNDER_REVIEW&assignee=me&scope=open');
    await screen.findByRole('link', { name: 'CLM-2026-000101' });

    const first = queueUrls()[0] ?? '';
    expect(first).toContain('status=UNDER_REVIEW');
    expect(first).toContain('assignee=me');
    expect(first).toContain('scope=open');
    expect(first).toContain('pageSize=25');
    expect(screen.getByRole('button', { name: /^Assigned to me/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('asks the server for a new order when a column heading is chosen', async () => {
    renderQueue();
    await screen.findByRole('link', { name: 'CLM-2026-000101' });

    fireEvent.click(screen.getByRole('button', { name: 'Claim' }));

    await waitFor(() => {
      const latest = queueUrls().at(-1) ?? '';
      expect(latest).toContain('sort=reference');
      expect(latest).toContain('order=asc');
    });
    expect(screen.getByRole('columnheader', { name: 'Claim' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });

  it('lets an officer take an unassigned claim and then refreshes the list', async () => {
    renderQueue();
    const take = await screen.findByRole('button', { name: 'Take CLM-2026-000101' });
    const before = queueUrls().length;

    fireEvent.click(take);

    await waitFor(() => {
      const posts = fetchMock.mock.calls.filter(
        ([url, init]) => url === '/api/staff/claims/c1/take' && init?.method === 'POST',
      );
      expect(posts).toHaveLength(1);
    });
    await waitFor(() => expect(queueUrls().length).toBeGreaterThan(before));
    expect(await screen.findByText('The claim is now yours.')).toBeInTheDocument();
  });

  it('shows a friendly message when nothing matches', async () => {
    fetchMock.mockImplementation((url) => {
      if (url.startsWith('/api/staff/claims?'))
        return Promise.resolve(
          reply(200, {
            claims: [],
            total: 0,
            page: 1,
            pageSize: 25,
            totals: { all: 5, unassigned: 0, mine: 0, byStatus: {} },
          }),
        );
      if (url === '/api/staff/officers') return Promise.resolve(reply(200, { officers: [] }));
      return Promise.resolve(reply(200, { claimTypes: [] }));
    });
    render(
      <MemoryRouter initialEntries={['/staff/claims?q=nobody']}>
        <ToastProvider>
          <StaffQueuePage />
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('No claims match these filters')).toBeInTheDocument();
  });
});
