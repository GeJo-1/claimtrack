/**
 * ============================================================
 * FILE: client/src/pages/SlaMonitorPage.test.tsx
 * PURPOSE: Proves the SLA monitor groups claims by days left, states the rules, and links only where allowed.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: claims fall under Overdue, Due
 *   today and "3 or more days left"; the rules in force are written out from what the server sent; a
 *   supervisor can open a claim while an administrator sees the same list without links; an empty list and a
 *   failed load are handled kindly.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock; Section 7 (SLA monitor); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlaMonitorClaim, SlaMonitorData } from '@/manage/types';
import type { SlaClock } from '@/staff/types';
import SlaMonitorPage from './SlaMonitorPage';

const auth = vi.hoisted(() => ({ role: 'SUPERVISOR' as 'SUPERVISOR' | 'ADMIN' }));
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => ({ user: { role: auth.role } }) }));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function item(
  id: string,
  reference: string,
  daysLeft: number,
  level: SlaClock['level'],
): SlaMonitorClaim {
  return {
    id,
    reference,
    status: 'APPROVED',
    priority: 'NORMAL',
    typeName: 'Motor: own damage',
    assignedTo: 'Kofi Asante',
    sla: {
      stage: 'DISCHARGE_VOUCHER',
      stageLabel: 'Discharge voucher to be signed',
      startedOn: '2026-12-18',
      dueOn: '2026-12-23',
      daysLeft,
      totalDays: 3,
      dayType: 'working',
      level,
    },
  };
}

const DATA: SlaMonitorData = {
  generatedAt: '2026-12-23T12:00:00.000Z',
  claims: [
    item('c1', 'CLM-2026-000201', -2, 'OVERDUE'),
    item('c2', 'CLM-2026-000202', 0, 'RED'),
    item('c3', 'CLM-2026-000203', 3, 'GREEN'),
  ],
  rules: {
    dischargeVoucherDays: 3,
    dischargeVoucherDayType: 'working',
    paymentWorkingDays: 5,
    amberWhenDaysLeft: 2,
    redWhenDaysLeft: 1,
    workingWeekdays: [1, 2, 3, 4, 5],
  },
  holidayCount: 2,
};

function serve(body: SlaMonitorData) {
  fetchMock.mockImplementation(() => Promise.resolve(reply(200, body)));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <SlaMonitorPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  auth.role = 'SUPERVISOR';
});

describe('SlaMonitorPage', () => {
  it('groups claims by how close the deadline is, with the words for each', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'SLA and risk monitor' });

    const overdue = within(screen.getByRole('region', { name: 'Overdue' }));
    expect(overdue.getByText('CLM-2026-000201')).toBeInTheDocument();
    expect(overdue.getByText('2 days overdue')).toBeInTheDocument();

    const today = within(screen.getByRole('region', { name: 'Due today' }));
    expect(today.getByText('CLM-2026-000202')).toBeInTheDocument();
    expect(today.getByText('Due today', { selector: 'p' })).toBeInTheDocument();

    const later = within(screen.getByRole('region', { name: '3 or more days left' }));
    expect(later.getByText('3 days left')).toBeInTheDocument();
    // Groups with no claims are not drawn.
    expect(screen.queryByRole('region', { name: '1 day left' })).not.toBeInTheDocument();
  });

  it('writes the rules in force from what the server used', async () => {
    serve(DATA);
    renderPage();
    const rules = within(await screen.findByRole('region', { name: 'The rules in force' }));

    expect(
      rules.getByText('Discharge voucher: 3 working days after liability is admitted.'),
    ).toBeInTheDocument();
    expect(
      rules.getByText('Payment: 5 working days after the voucher is signed.'),
    ).toBeInTheDocument();
    expect(
      rules.getByText('Amber when 2 days or fewer are left, red when 1 or fewer.'),
    ).toBeInTheDocument();
    expect(
      rules.getByText(
        'Working days are Monday, Tuesday, Wednesday, Thursday, Friday; 2 public holidays are skipped.',
      ),
    ).toBeInTheDocument();
  });

  it('lets a supervisor open a claim, but not an administrator', async () => {
    serve(DATA);
    const supervisorView = renderPage();
    expect(await screen.findByRole('link', { name: 'CLM-2026-000201' })).toHaveAttribute(
      'href',
      '/staff/claims/c1',
    );
    supervisorView.unmount();

    auth.role = 'ADMIN';
    renderPage();
    expect(await screen.findByText('CLM-2026-000201')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CLM-2026-000201' })).not.toBeInTheDocument();
  });

  it('says so when no deadline is running', async () => {
    serve({ ...DATA, claims: [] });
    renderPage();
    expect(await screen.findByText('No NIC deadlines are running')).toBeInTheDocument();
  });

  it('offers to try again when the list cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, DATA));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('CLM-2026-000201')).toBeInTheDocument());
  });
});
