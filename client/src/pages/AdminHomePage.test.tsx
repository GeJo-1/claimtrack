/**
 * ============================================================
 * FILE: client/src/pages/AdminHomePage.test.tsx
 * PURPOSE: Proves the administrator home shows the right counts, the role breakdown, the deadline rules in
 *   plain English and the latest activity, links to every administration page, and lets each part recover
 *   on its own when that part fails to load.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server that holds six accounts, three claim types,
 *   one set of deadline rules, three holidays and two audit entries. It then reads the screen like a person.
 *   The sign-in state is faked (an administrator) so no sign-in call is needed.
 * RELATED REQUIREMENT: Section 4 (Administrator role); Goal 3 (operational visibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SlaRules } from '@claimtrack/shared';
import { setCsrfToken } from '@/lib/api';
import AdminHomePage from './AdminHomePage';

vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-me', role: 'ADMIN', firstName: 'Efua', lastName: 'Owusu' },
  }),
}));

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

const person = (
  id: string,
  role: string,
  extra: { status?: 'ACTIVE' | 'DEACTIVATED'; locked?: boolean } = {},
) => ({
  id,
  firstName: `First${id}`,
  lastName: `Last${id}`,
  email: `${id}@claimtrack.demo`,
  role,
  status: extra.status ?? 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: null,
  locked: extra.locked ?? false,
  openClaims: null,
});

// Five accounts are active (two customers, one officer, one supervisor, one administrator);
// one customer is deactivated and one active customer is locked.
const USERS = {
  users: [
    person('c1', 'CUSTOMER'),
    person('c2', 'CUSTOMER', { locked: true }),
    person('c3', 'CUSTOMER', { status: 'DEACTIVATED' }),
    person('o1', 'CLAIMS_OFFICER'),
    person('s1', 'SUPERVISOR'),
    person('a1', 'ADMIN'),
  ],
  total: 6,
};

const type = (id: string, name: string, isActive: boolean) => ({
  id,
  code: name.toUpperCase(),
  name,
  description: null,
  icon: 'motor',
  isActive,
  claimCount: 0,
  checklist: [],
});
const CLAIM_TYPES = {
  claimTypes: [type('t1', 'Motor', true), type('t2', 'Fire', true), type('t3', 'Marine', false)],
};

const RULES: SlaRules = {
  dischargeVoucherDays: 4,
  dischargeVoucherDayType: 'calendar',
  paymentWorkingDays: 6,
  amberWhenDaysLeft: 3,
  redWhenDaysLeft: 1,
  workingWeekdays: [1, 2, 3, 4, 5],
};
const SETTINGS = {
  rules: RULES,
  defaults: RULES,
  holidays: [
    { id: 'h1', date: '2026-12-25', name: 'Christmas Day' },
    { id: 'h2', date: '2026-12-26', name: 'Boxing Day' },
    { id: 'h3', date: '2027-01-01', name: 'New Year’s Day' },
  ],
};

const AUDIT = {
  entries: [
    {
      id: 2,
      createdAt: '2026-12-27T10:00:00.000Z',
      action: 'SETTINGS_CHANGED',
      actorId: 'a1',
      actorRole: 'ADMIN',
      actorLabel: 'Efua Owusu',
      claimId: null,
      claimReference: null,
      entityType: null,
      entityId: null,
      beforeValue: null,
      afterValue: null,
      detail: null,
    },
    {
      id: 1,
      createdAt: '2026-12-27T09:00:00.000Z',
      action: 'LOGIN_FAILED',
      actorId: null,
      actorRole: null,
      actorLabel: null,
      claimId: null,
      claimReference: null,
      entityType: null,
      entityId: null,
      beforeValue: null,
      afterValue: null,
      detail: null,
    },
  ],
  nextCursor: null,
};

/** A fake server. Paths in "broken" answer with a server error (a later reload may succeed). */
function fakeServer(broken: string[] = []): void {
  const answers: Record<string, unknown> = {
    '/api/users': USERS,
    '/api/claim-type-settings': CLAIM_TYPES,
    '/api/settings': SETTINGS,
    '/api/audit?limit=5': AUDIT,
  };
  fetchMock.mockImplementation((url: string) => {
    if (broken.includes(url)) {
      broken.splice(broken.indexOf(url), 1); // fails once, then recovers
      return Promise.resolve(reply(500, { error: { code: 'SERVER', message: 'Failed.' } }));
    }
    const body = answers[url];
    return Promise.resolve(
      body === undefined
        ? reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } })
        : reply(200, body),
    );
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminHomePage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the administrator home', () => {
  it('greets the administrator and says claim contents stay private', async () => {
    fakeServer();
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Administrator home' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Welcome back, Efua/)).toBeInTheDocument();
    expect(screen.getByText(/never see what is inside a claim/i)).toBeInTheDocument();
    // The old placeholder wording is gone.
    expect(screen.queryByText(/built in a later step/i)).not.toBeInTheDocument();
  });

  it('shows live counts in the tiles, each linking to where the thing is managed', async () => {
    fakeServer();
    renderPage();

    const tiles = within(await screen.findByRole('list', { name: 'System at a glance' }));
    // The numbers arrive after the first draw.
    await waitFor(() => {
      const items = tiles.getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('5'); // active accounts
      expect(items[1]).toHaveTextContent('1'); // locked accounts
      expect(items[2]).toHaveTextContent('2'); // claim types switched on
      expect(items[3]).toHaveTextContent('3'); // public holidays
    });

    expect(tiles.getByRole('link', { name: 'Active accounts' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(tiles.getByRole('link', { name: 'Locked accounts' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(tiles.getByRole('link', { name: 'Claim types switched on' })).toHaveAttribute(
      'href',
      '/admin/claim-types',
    );
    expect(tiles.getByRole('link', { name: 'Public holidays listed' })).toHaveAttribute(
      'href',
      '/admin/settings',
    );
  });

  it('counts people by role (active accounts only) and mentions deactivated ones', async () => {
    fakeServer();
    renderPage();

    const section = within(await screen.findByRole('region', { name: 'People by role' }));
    await screen.findByText('Customer');
    const customer = section.getByText('Customer').closest('li');
    expect(customer).toHaveTextContent('2'); // c3 is deactivated, so not counted
    expect(
      section.getByText('1 account is deactivated and not counted above.'),
    ).toBeInTheDocument();
  });

  it('describes the deadline rules in plain English', async () => {
    fakeServer();
    renderPage();

    expect(
      await screen.findByText('A discharge voucher is due within 4 days (calendar days).'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Payment is due within 6 days (working days) of the voucher being signed.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('A deadline turns amber with 3 days left and red with 1 day left.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Working days are Monday to Friday, not counting public holidays.'),
    ).toBeInTheDocument();
  });

  it('shows the latest audit entries in plain words, with System for unknown people', async () => {
    fakeServer();
    renderPage();

    const section = within(await screen.findByRole('region', { name: 'Latest activity' }));
    expect(await section.findByText('Settings changed')).toBeInTheDocument();
    expect(section.getByText('Efua Owusu')).toBeInTheDocument();
    expect(section.getByText('Sign-in failed')).toBeInTheDocument();
    expect(section.getByText('System')).toBeInTheDocument();
    expect(section.getByRole('link', { name: 'Open the audit log' })).toHaveAttribute(
      'href',
      '/manage/audit',
    );
  });

  it('links to the other administration and management pages', async () => {
    fakeServer();
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Administrator home' });

    expect(screen.getByRole('link', { name: 'Manage users' })).toHaveAttribute(
      'href',
      '/admin/users',
    );
    expect(screen.getByRole('link', { name: 'Change settings' })).toHaveAttribute(
      'href',
      '/admin/settings',
    );
    expect(screen.getByRole('link', { name: 'SLA monitor' })).toHaveAttribute(
      'href',
      '/manage/sla',
    );
    expect(screen.getByRole('link', { name: 'Management dashboard' })).toHaveAttribute(
      'href',
      '/manage',
    );
  });

  it('lets one failing part recover on its own while the others still show', async () => {
    fakeServer(['/api/settings']); // the settings request fails the first time only
    const user = userEvent.setup();
    renderPage();

    // The rest of the page is fine.
    const activity = within(await screen.findByRole('region', { name: 'Latest activity' }));
    expect(await activity.findByText('Settings changed')).toBeInTheDocument();

    // Only the deadline rules part shows the error and offers "Try again".
    const rules = within(screen.getByRole('region', { name: 'Deadline rules' }));
    await user.click(await rules.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('A discharge voucher is due within 4 days (calendar days).'),
    ).toBeInTheDocument();
  });
});
