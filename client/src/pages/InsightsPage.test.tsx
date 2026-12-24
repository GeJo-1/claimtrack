/**
 * ============================================================
 * FILE: client/src/pages/InsightsPage.test.tsx
 * PURPOSE: Proves the bottleneck and flags page tells the truth about the numbers and stays careful about flags.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: each stage shows who holds
 *   the claim, how long finished stays took and how many are waiting now; the slowest stage and the longest
 *   wait are named in words; a customer wait is marked as not a team delay; stages with few finished stays
 *   say so; flags are grouped with the rule behind each group and the page says a flag is a question, not a
 *   finding; a supervisor can open flagged claims while an administrator cannot; and the empty and failed
 *   cases are handled kindly.
 * RELATED REQUIREMENT: Section 5.5 (bottleneck view, duplicate and anomaly flags); Section 9 (tests)
 * ============================================================
 */

import { CLAIM_STATUS_LABELS, type ClaimStatus } from '@claimtrack/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InsightStage, InsightsData } from '@/manage/types';
import InsightsPage from './InsightsPage';

const auth = vi.hoisted(() => ({ role: 'SUPERVISOR' as 'SUPERVISOR' | 'ADMIN' }));
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => ({ user: { role: auth.role } }) }));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stage(
  status: ClaimStatus,
  holder: string,
  overrides: Partial<InsightStage> = {},
): InsightStage {
  return {
    status,
    holder,
    teamOwned: holder !== 'Customer',
    waitingNow: 0,
    longestWaitDays: 0,
    completedStays: 0,
    avgStayDays: null,
    longestStayDays: null,
    ...overrides,
  };
}

const DATA: InsightsData = {
  generatedAt: '2026-12-23T12:00:00.000Z',
  minSample: 3,
  stages: [
    stage('SUBMITTED', 'Claims team', {
      waitingNow: 2,
      longestWaitDays: 8,
      completedStays: 3,
      avgStayDays: 4,
      longestStayDays: 6,
    }),
    stage('UNDER_REVIEW', 'Claims officer', {
      completedStays: 3,
      avgStayDays: 1,
      longestStayDays: 1,
    }),
    stage('INFORMATION_REQUESTED', 'Customer', { waitingNow: 1, longestWaitDays: 1 }),
    stage('ASSESSMENT', 'Claims officer', {
      completedStays: 2,
      avgStayDays: 9.5,
      longestStayDays: 13,
    }),
    stage('DECISION_PENDING', 'Supervisor'),
    stage('APPROVED', 'Settlement'),
  ],
  slowestStage: 'SUBMITTED',
  longestWaitingStage: 'SUBMITTED',
  flags: {
    rules: {
      repeatClaims: { count: 3, withinDays: 90 },
      highAmount: { timesTypical: 3, minClaimsOfType: 4 },
      lateReportDays: 90,
    },
    total: 3,
    byKind: [
      { kind: 'POSSIBLE_DUPLICATE', label: 'Possible duplicate', count: 1 },
      { kind: 'REPEAT_CLAIMANT', label: 'Several claims from one customer', count: 0 },
      { kind: 'HIGH_AMOUNT', label: 'Unusually large estimate', count: 1 },
      { kind: 'LATE_REPORT', label: 'Reported long after the incident', count: 1 },
    ],
    items: [
      {
        kind: 'POSSIBLE_DUPLICATE',
        claims: [
          { id: 'c1', reference: 'CLM-2026-000001', typeName: 'Motor: own damage' },
          { id: 'c2', reference: 'CLM-2026-000002', typeName: 'Motor: own damage' },
        ],
        reason: '2 claims share policy MTR-1 and the incident date 10 Dec 2026.',
      },
      {
        kind: 'HIGH_AMOUNT',
        claims: [{ id: 'c3', reference: 'CLM-2026-000003', typeName: 'Motor: own damage' }],
        reason:
          'The estimate of GHS 9,000.00 is 8.6 times the typical GHS 1,050.00 for Motor: own damage.',
      },
      {
        kind: 'LATE_REPORT',
        claims: [{ id: 'c3', reference: 'CLM-2026-000003', typeName: 'Motor: own damage' }],
        reason: 'Submitted 139 days after the incident.',
      },
    ],
  },
};

function serve(body: InsightsData) {
  fetchMock.mockImplementation(() => Promise.resolve(reply(200, body)));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <InsightsPage />
    </MemoryRouter>,
  );

/** The row (list item) for a stage, found by its heading. */
const stageRow = (status: ClaimStatus) => {
  const heading = screen.getByRole('heading', { level: 3, name: CLAIM_STATUS_LABELS[status] });
  const row = heading.closest('li');
  if (!row) throw new Error(`No row for ${status}`);
  return within(row);
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  auth.role = 'SUPERVISOR';
});

describe('InsightsPage: where claims wait', () => {
  it('shows who holds each stage, how long finished stays took and how many wait now', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Bottlenecks and flags' });

    const submitted = stageRow('SUBMITTED');
    expect(submitted.getByText('Held by: Claims team')).toBeInTheDocument();
    expect(submitted.getByText('Usually takes 4 days')).toBeInTheDocument();
    expect(submitted.getByText(/Longest 6 days/)).toBeInTheDocument();
    expect(submitted.getByText('2 waiting now')).toBeInTheDocument();
    expect(submitted.getByText('Longest: 8 days')).toBeInTheDocument();

    expect(stageRow('DECISION_PENDING').getByText('Nothing waiting now')).toBeInTheDocument();
    expect(stageRow('DECISION_PENDING').getByText('No finished stays yet.')).toBeInTheDocument();
  });

  it('names the slowest stage and the longest wait in words', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Bottlenecks and flags' });

    expect(stageRow('SUBMITTED').getByText('Slowest stage')).toBeInTheDocument();
    expect(stageRow('SUBMITTED').getByText('Longest wait now')).toBeInTheDocument();
    expect(screen.getAllByText('Slowest stage')).toHaveLength(1);
    expect(stageRow('ASSESSMENT').queryByText('Slowest stage')).not.toBeInTheDocument();
  });

  it('says a customer wait is not a team delay, and warns when few stays back a figure up', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Bottlenecks and flags' });

    expect(
      stageRow('INFORMATION_REQUESTED').getByText('Held by: Customer (not a team delay)'),
    ).toBeInTheDocument();
    expect(
      stageRow('ASSESSMENT').getByText('Only 2 finished, so treat this as a rough guide.'),
    ).toBeInTheDocument();
    expect(stageRow('SUBMITTED').queryByText(/rough guide/)).not.toBeInTheDocument();
  });
});

describe('InsightsPage: flags', () => {
  it('says a flag is a question and groups flags with the rule behind each group', async () => {
    serve(DATA);
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Bottlenecks and flags' });

    expect(
      screen.getByText(/A flag is a question for a person, not a finding/),
    ).toBeInTheDocument();

    const duplicates = within(screen.getByRole('region', { name: 'Possible duplicate' }));
    expect(
      duplicates.getByText('2 claims share policy MTR-1 and the incident date 10 Dec 2026.'),
    ).toBeInTheDocument();
    expect(
      duplicates.getByText(
        'Two or more claims with the same policy number, or the same vehicle, on the same incident date.',
      ),
    ).toBeInTheDocument();

    const late = within(screen.getByRole('region', { name: 'Reported long after the incident' }));
    expect(
      late.getByText('A claim submitted 90 days or more after the incident.'),
    ).toBeInTheDocument();

    // A group with no flags is not drawn.
    expect(
      screen.queryByRole('region', { name: 'Several claims from one customer' }),
    ).not.toBeInTheDocument();
  });

  it('lets a supervisor open flagged claims, but not an administrator', async () => {
    serve(DATA);
    const supervisorView = renderPage();
    const links = await screen.findAllByRole('link', { name: 'CLM-2026-000003' });
    expect(links[0]).toHaveAttribute('href', '/staff/claims/c3');
    supervisorView.unmount();

    auth.role = 'ADMIN';
    renderPage();
    expect((await screen.findAllByText('CLM-2026-000003')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'CLM-2026-000003' })).not.toBeInTheDocument();
  });

  it('says so when nothing is flagged', async () => {
    serve({
      ...DATA,
      flags: {
        ...DATA.flags,
        total: 0,
        items: [],
        byKind: DATA.flags.byKind.map((k) => ({ ...k, count: 0 })),
      },
    });
    renderPage();
    expect(await screen.findByText('Nothing is flagged')).toBeInTheDocument();
  });

  it('says how many are shown when the list is capped', async () => {
    serve({ ...DATA, flags: { ...DATA.flags, total: 75 } });
    renderPage();
    expect(await screen.findByText('Showing 3 of 75 flags.')).toBeInTheDocument();
  });
});

describe('InsightsPage: loading problems', () => {
  it('offers to try again when the data cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, DATA));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Where claims wait')).toBeInTheDocument());
  });
});
