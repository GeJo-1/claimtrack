/**
 * ============================================================
 * FILE: client/src/pages/AuditLogPage.test.tsx
 * PURPOSE: Proves the audit screen shows entries in plain words, filters only when asked, pages correctly and keeps the CSV link in step.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: entries show a friendly
 *   action name, the person, their role and the detail; a supervisor gets a link to the claim and an
 *   administrator does not; typing in a filter does nothing until "Apply filters" is pressed, then the
 *   server is asked with those filters and the CSV link carries the same ones; "Load more" asks for the
 *   next page with the bookmark the server gave and adds it to the list; and the empty and failed
 *   cases are handled kindly.
 * RELATED REQUIREMENT: Section 5.4 (audit trail viewer with filters); Section 5.5 (exports); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import type { AuditEntry, AuditResponse } from '@/manage/types';
import AuditLogPage from './AuditLogPage';

const auth = vi.hoisted(() => ({ role: 'SUPERVISOR' as 'SUPERVISOR' | 'ADMIN' }));
vi.mock('@/auth/AuthContext', () => ({ useAuth: () => ({ user: { role: auth.role } }) }));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function entry(id: number, overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id,
    createdAt: '2026-12-22T10:00:00.000Z',
    action: 'STATUS_CHANGED',
    actorRole: 'CLAIMS_OFFICER',
    actorLabel: 'Kofi Asante',
    claimId: 'c1',
    claimReference: 'CLM-2026-000001',
    detail: 'Under review to Assessment',
    ...overrides,
  };
}

const FIRST_PAGE: AuditResponse = {
  entries: [
    entry(3),
    entry(2, {
      action: 'LOGIN_FAILED',
      actorRole: null,
      actorLabel: null,
      claimId: null,
      claimReference: null,
      detail: 'Unknown email',
    }),
  ],
  nextCursor: null,
};

/** Every address the page has asked the server for, in order. */
const asked = (): string[] => fetchMock.mock.calls.map((call) => String(call[0]));

function serve(first: AuditResponse = FIRST_PAGE) {
  fetchMock.mockImplementation(() => Promise.resolve(reply(200, first)));
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <AuditLogPage />
      </ToastProvider>
    </MemoryRouter>,
  );

/** The entries area, once the list has loaded (before that the page shows a loading placeholder instead). */
const entriesRegion = () => within(screen.getByRole('region', { name: 'Audit entries' }));
const loadedEntries = async () =>
  within(await screen.findByRole('region', { name: 'Audit entries' }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  auth.role = 'SUPERVISOR';
  // Only the clock is fixed (Thursday 24 December 2026) so the calendars always open on the same month.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AuditLogPage: reading entries', () => {
  it('shows plain-English actions with the person, role and detail', async () => {
    serve();
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Audit log' });

    const list = await loadedEntries();
    expect(list.getByText('Status changed')).toBeInTheDocument();
    expect(list.getByText(/Kofi Asante/)).toBeInTheDocument();
    expect(list.getByText(/Claims Officer/)).toBeInTheDocument();
    expect(list.getByText('Under review to Assessment')).toBeInTheDocument();

    // A system entry with nobody behind it is labelled as such.
    expect(list.getByText('Sign-in failed')).toBeInTheDocument();
    expect(list.getByText('System')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 entries, newest first.')).toBeInTheDocument();
  });

  it('links to the claim for a supervisor but not for an administrator', async () => {
    serve();
    const supervisorView = renderPage();
    expect(await screen.findByRole('link', { name: 'CLM-2026-000001' })).toHaveAttribute(
      'href',
      '/staff/claims/c1',
    );
    supervisorView.unmount();

    auth.role = 'ADMIN';
    renderPage();
    expect(await screen.findByText('CLM-2026-000001')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CLM-2026-000001' })).not.toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    serve({ entries: [], nextCursor: null });
    renderPage();
    expect(await screen.findByText('No entries match')).toBeInTheDocument();
  });

  it('offers to try again when the log cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    fetchMock.mockResolvedValue(reply(200, FIRST_PAGE));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(entriesRegion().getByText('Status changed')).toBeInTheDocument());
  });
});

describe('AuditLogPage: filters and the CSV link', () => {
  it('waits for "Apply filters", then asks the server with those filters and updates the CSV link', async () => {
    serve();
    renderPage();
    await loadedEntries();
    expect(screen.getByRole('link', { name: 'Download CSV' })).toHaveAttribute(
      'href',
      '/api/audit/export',
    );
    const callsBefore = asked().length;

    fireEvent.change(screen.getByLabelText('Person'), { target: { value: 'kofi' } });
    fireEvent.click(screen.getByRole('button', { name: 'From' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tuesday 1 December 2026' }));
    // Typing alone changes nothing.
    expect(asked()).toHaveLength(callsBefore);

    fireEvent.click(screen.getByRole('combobox', { name: 'Action' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Status changed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => expect(asked().some((url) => url.includes('actor=kofi'))).toBe(true));
    const url = asked().find((item) => item.includes('actor=kofi')) ?? '';
    expect(url).toContain('action=STATUS_CHANGED');
    expect(url).toContain('from=2026-12-01T00%3A00%3A00.000Z');
    expect(url).toContain('limit=50');

    const link = screen.getByRole('link', { name: 'Download CSV' }).getAttribute('href') ?? '';
    expect(link).toContain('/api/audit/export?');
    expect(link).toContain('actor=kofi');
    expect(link).toContain('action=STATUS_CHANGED');
    expect(link).not.toContain('limit');
  });

  it('clears the filters', async () => {
    serve();
    renderPage();
    await loadedEntries();

    fireEvent.change(screen.getByLabelText('Person'), { target: { value: 'kofi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Download CSV' }).getAttribute('href')).toContain(
        'actor=kofi',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('link', { name: 'Download CSV' })).toHaveAttribute(
      'href',
      '/api/audit/export',
    );
    expect(screen.getByLabelText('Person')).toHaveValue('');
  });
});

describe('AuditLogPage: the date calendars', () => {
  it('stops the "To" calendar offering days before the "From" day', async () => {
    serve();
    renderPage();
    await loadedEntries();

    fireEvent.click(screen.getByRole('button', { name: 'From' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tuesday 1 December 2026' }));
    expect(screen.getByRole('button', { name: 'From' })).toHaveTextContent('1 Dec 2026');

    fireEvent.click(screen.getByRole('button', { name: 'To' }));
    expect(screen.getByRole('button', { name: 'Monday 30 November 2026' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Wednesday 2 December 2026' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });
});

describe('AuditLogPage: paging', () => {
  it('loads the next page with the bookmark the server gave and adds it to the list', async () => {
    fetchMock.mockImplementation((url) =>
      Promise.resolve(
        String(url).includes('cursor=40')
          ? reply(200, {
              entries: [entry(39, { action: 'NOTE_ADDED', detail: 'Called the customer' })],
              nextCursor: null,
            })
          : reply(200, {
              entries: [
                entry(41),
                entry(40, { action: 'LOGOUT', claimId: null, claimReference: null, detail: null }),
              ],
              nextCursor: 40,
            }),
      ),
    );
    renderPage();
    await loadedEntries();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await entriesRegion().findByText('Internal note added')).toBeInTheDocument();
    expect(asked().some((url) => url.includes('cursor=40'))).toBe(true);

    // The first page is still there, and with no bookmark left the button is gone.
    expect(entriesRegion().getByText('Signed out')).toBeInTheDocument();
    expect(screen.getByText('Showing 3 entries, newest first.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });
});
