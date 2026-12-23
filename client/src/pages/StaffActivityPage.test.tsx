/**
 * ============================================================
 * FILE: client/src/pages/StaffActivityPage.test.tsx
 * PURPOSE: Proves "My activity" shows the weekly totals and the person's recent actions in plain words.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: the tiles add up the week's
 *   actions; each entry is named in plain words, links to its claim and loses the technical request number;
 *   entries are grouped under their day; an empty list and a failed load are handled kindly.
 * RELATED REQUIREMENT: Section 5.3 (my activity); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityResponse } from '@/staff/types';
import StaffActivityPage from './StaffActivityPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const RESPONSE: ActivityResponse = {
  lastSevenDays: {
    STATUS_CHANGED: 2,
    DOCUMENT_DOWNLOADED: 3,
    DECISION_RECOMMENDED: 1,
    NOTE_ADDED: 1,
  },
  activity: [
    {
      id: 3,
      createdAt: '2026-12-22T14:00:00.000Z',
      action: 'DOCUMENT_DOWNLOADED',
      claimId: 'c1',
      claimReference: 'CLM-2026-000101',
      detail: 'Viewed "damage-front.jpg" (request abc-123)',
    },
    {
      id: 2,
      createdAt: '2026-12-22T09:00:00.000Z',
      action: 'NOTE_ADDED',
      claimId: 'c1',
      claimReference: 'CLM-2026-000101',
      detail: null,
    },
    {
      id: 1,
      createdAt: '2026-12-21T10:00:00.000Z',
      action: 'STATUS_CHANGED',
      claimId: 'c2',
      claimReference: 'CLM-2026-000102',
      detail: 'Moved from Submitted to Under review',
    },
  ],
};

function serve(body: ActivityResponse) {
  fetchMock.mockImplementation(() => Promise.resolve(reply(200, body)));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <StaffActivityPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('StaffActivityPage', () => {
  it('adds up the week and names each action in plain words', async () => {
    serve(RESPONSE);
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'My activity' });
    const week = screen.getByRole('region', { name: 'Your last 7 days' });
    expect(within(week).getByText('7')).toBeInTheDocument(); // 2 + 3 + 1 + 1
    expect(within(week).getByText('Documents opened').previousSibling).toHaveTextContent('3');
    expect(within(week).getByText('Status changes').previousSibling).toHaveTextContent('2');
    expect(within(week).getByText('Decisions').previousSibling).toHaveTextContent('1');

    expect(screen.getByText('Document opened')).toBeInTheDocument();
    expect(screen.getByText('Note added')).toBeInTheDocument();
    expect(screen.getByText('Status changed')).toBeInTheDocument();
    expect(screen.getByText('Viewed "damage-front.jpg"')).toBeInTheDocument(); // request number removed
    expect(screen.queryByText(/abc-123/)).not.toBeInTheDocument();
  });

  it('links each entry to its claim and groups entries by day', async () => {
    serve(RESPONSE);
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'My activity' });
    const links = screen.getAllByRole('link', { name: 'CLM-2026-000101' });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/staff/claims/c1');
    // Two different days make two groups.
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });

  it('says calmly when there is nothing yet', async () => {
    serve({ activity: [], lastSevenDays: {} });
    renderPage();
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('offers to try again when the list cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, RESPONSE));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Note added')).toBeInTheDocument());
  });
});
