/**
 * ============================================================
 * FILE: client/src/pages/AdminUsersPage.test.tsx
 * PURPOSE: Proves the administrator's Users page lists accounts, filters them, protects the signed-in
 *   administrator's own row, adds staff accounts, changes roles, deactivates, reactivates and resets passwords,
 *   and shows the one-time password only in its own window.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server that holds a small list of accounts, then
 *   clicks and types like a person and checks what appears on screen and what was sent to the server.
 *   The server's own rules (last administrator, no self-changes and so on) are proved in the API tests, so here
 *   the fake server only needs to show that the page displays a refusal kindly.
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (user management); Goal 2 (accessibility)
 * ============================================================
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUserRow, UsersResponse } from '@claimtrack/shared';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import AdminUsersPage from './AdminUsersPage';

vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-me', role: 'ADMIN', firstName: 'Efua', lastName: 'Owusu' } }),
}));

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

// Older test browsers do not know the built-in <dialog> methods the pop-up windows use.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  if (typeof proto.showModal !== 'function') {
    proto.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
  if (typeof proto.close !== 'function') {
    proto.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  }
});

function person(
  overrides: Partial<AdminUserRow> & Pick<AdminUserRow, 'id' | 'firstName' | 'lastName'>,
) {
  const row: AdminUserRow = {
    email: `${overrides.firstName.toLowerCase()}@claimtrack.demo`,
    role: 'CLAIMS_OFFICER',
    status: 'ACTIVE',
    createdAt: '2026-11-01T09:00:00.000Z',
    lastLoginAt: '2026-12-20T09:00:00.000Z',
    locked: false,
    openClaims: 0,
    ...overrides,
  };
  return row;
}

const ME = person({
  id: 'u-me',
  firstName: 'Efua',
  lastName: 'Owusu',
  role: 'ADMIN',
  openClaims: null,
});
const KOFI = person({ id: 'u-kofi', firstName: 'Kofi', lastName: 'Asante', openClaims: 3 });
const YAW = person({
  id: 'u-yaw',
  firstName: 'Yaw',
  lastName: 'Darko',
  status: 'DEACTIVATED',
  locked: true,
  lastLoginAt: null,
});
const KOJO = person({
  id: 'u-kojo',
  firstName: 'Kojo',
  lastName: 'Appiah',
  role: 'CUSTOMER',
  openClaims: null,
});

type Answers = {
  post?: (url: string, body: unknown) => Response;
  put?: (url: string, body: unknown) => Response;
};

/** A fake server that serves the list of accounts and answers the change requests. */
function fakeServer(answers: Answers = {}): void {
  const users = [ME, KOFI, YAW, KOJO];
  fetchMock.mockImplementation((url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body) as unknown) : undefined;
    if (url === '/api/users' && method === 'GET')
      return Promise.resolve(reply(200, { users, total: users.length } satisfies UsersResponse));
    if (method === 'POST')
      return Promise.resolve(answers.post?.(url, body) ?? reply(200, { user: KOFI }));
    if (method === 'PUT')
      return Promise.resolve(answers.put?.(url, body) ?? reply(200, { user: KOFI }));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

const calls = (method: string) =>
  fetchMock.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === method);
const bodyOf = (call: unknown[] | undefined): unknown =>
  call ? JSON.parse(String((call[1] as { body?: string }).body)) : undefined;

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter>
        <AdminUsersPage />
      </MemoryRouter>
    </ToastProvider>,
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

describe('the Users page: the list', () => {
  it('shows every account with its role, state and open claims', async () => {
    fakeServer();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Users' })).toBeInTheDocument();
    const list = within(await screen.findByRole('region', { name: 'Accounts' }));
    expect(list.getByText('Kofi Asante')).toBeInTheDocument();
    expect(list.getByText(/3 open claims/)).toBeInTheDocument();
    expect(list.getByText('Deactivated')).toBeInTheDocument();
    expect(list.getByText('Locked')).toBeInTheDocument();
    expect(list.getByText(/Has not signed in yet/)).toBeInTheDocument();
    expect(screen.getByText(/Showing 4 of 4 accounts/)).toBeInTheDocument();
  });

  it('gives the signed-in administrator no buttons on their own row', async () => {
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    expect(screen.getByText(/Efua Owusu/)).toBeInTheDocument();
    expect(screen.getByText(/ask another administrator/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Efua Owusu/ })).not.toBeInTheDocument();
  });

  it('offers the right buttons for each kind of account', async () => {
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    expect(screen.getByRole('button', { name: 'Change role of Kofi Asante' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deactivate Kofi Asante' })).toBeInTheDocument();
    // A customer cannot be given a staff role, but can have a password reset.
    expect(
      screen.queryByRole('button', { name: 'Change role of Kojo Appiah' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reset password for Kojo Appiah' }),
    ).toBeInTheDocument();
    // A deactivated account can only be switched back on.
    expect(screen.getByRole('button', { name: 'Reactivate Yaw Darko' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reset password for Yaw Darko' }),
    ).not.toBeInTheDocument();
  });

  it('narrows the list by search and by role', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.type(screen.getByLabelText('Search'), 'kofi');
    expect(screen.queryByText('Kojo Appiah')).not.toBeInTheDocument();
    expect(screen.getByText('Kofi Asante')).toBeInTheDocument();
    expect(screen.getByText(/Showing 1 of 4 accounts/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search'));
    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'Customer' }));
    expect(screen.getByText('Kojo Appiah')).toBeInTheDocument();
    expect(screen.queryByText('Kofi Asante')).not.toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.type(screen.getByLabelText('Search'), 'zzzz');
    expect(await screen.findByText('No accounts match')).toBeInTheDocument();
  });

  it('offers to try again when the list cannot be loaded', async () => {
    const user = userEvent.setup();
    fakeServer();
    // A one-off answer is used before the normal ones, so the first load fails and the retry works.
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Kofi Asante')).toBeInTheDocument();
  });
});

describe('the Users page: adding a staff account', () => {
  it('checks the form before sending anything', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Add staff account' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add a staff account' }));
    await user.click(dialog.getByRole('button', { name: 'Create account' }));

    expect(dialog.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(calls('POST')).toHaveLength(0);
  });

  it('creates the account and shows the one-time password in its own window', async () => {
    const user = userEvent.setup();
    fakeServer({
      post: (url) =>
        url === '/api/users'
          ? reply(201, {
              user: person({
                id: 'u-new',
                firstName: 'Ama',
                lastName: 'Mensah',
                role: 'SUPERVISOR',
              }),
              temporaryPassword: 'Kxmp-4827-Wnrq',
            })
          : reply(200, {}),
    });
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Add staff account' }));
    const form = within(await screen.findByRole('dialog', { name: 'Add a staff account' }));
    await user.type(form.getByLabelText('First name'), 'Ama');
    await user.type(form.getByLabelText('Last name'), 'Mensah');
    await user.type(form.getByLabelText('Email address'), 'ama.mensah@claimtrack.demo');
    await user.click(form.getByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'Supervisor' }));
    await user.click(form.getByRole('button', { name: 'Create account' }));

    const sent = bodyOf(calls('POST')[0]) as Record<string, unknown>;
    expect(sent).toMatchObject({
      firstName: 'Ama',
      lastName: 'Mensah',
      email: 'ama.mensah@claimtrack.demo',
      role: 'SUPERVISOR',
    });

    const panel = within(await screen.findByRole('dialog', { name: 'Account created' }));
    expect(panel.getByText('Kxmp-4827-Wnrq')).toBeInTheDocument();
    expect(panel.getByText(/\/staff-login/)).toBeInTheDocument();

    await user.click(panel.getByRole('button', { name: 'I have noted it' }));
    await waitFor(() => expect(screen.queryByText('Kxmp-4827-Wnrq')).not.toBeInTheDocument());
  });

  it("shows the server's message next to the email field when the address is taken", async () => {
    const user = userEvent.setup();
    fakeServer({
      post: () =>
        reply(409, {
          error: {
            code: 'CONFLICT',
            message: 'Please check the highlighted fields.',
            fieldErrors: { email: ['An account with this email already exists.'] },
          },
        }),
    });
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Add staff account' }));
    const form = within(await screen.findByRole('dialog', { name: 'Add a staff account' }));
    await user.type(form.getByLabelText('First name'), 'Ama');
    await user.type(form.getByLabelText('Last name'), 'Mensah');
    await user.type(form.getByLabelText('Email address'), 'kofi@claimtrack.demo');
    await user.click(form.getByRole('button', { name: 'Create account' }));

    expect(await form.findByText('An account with this email already exists.')).toBeInTheDocument();
  });
});

describe('the Users page: changing an account', () => {
  it('changes a role and says the person is signed out', async () => {
    const user = userEvent.setup();
    fakeServer({
      put: () => reply(200, { user: { ...KOFI, role: 'SUPERVISOR' } }),
    });
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Change role of Kofi Asante' }));
    const dialog = within(await screen.findByRole('dialog', { name: /Change role: Kofi Asante/ }));
    expect(dialog.getByText(/signed out at once/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Save role' })).toBeDisabled();

    await user.click(dialog.getByRole('combobox', { name: 'New role' }));
    await user.click(await screen.findByRole('option', { name: 'Supervisor' }));
    await user.click(dialog.getByRole('button', { name: 'Save role' }));

    await waitFor(() => expect(calls('PUT')).toHaveLength(1));
    expect(calls('PUT')[0]?.[0]).toBe('/api/users/u-kofi/role');
    expect(bodyOf(calls('PUT')[0])).toEqual({ role: 'SUPERVISOR' });
    expect(await screen.findByText(/is now a Supervisor/)).toBeInTheDocument();
  });

  it('asks before deactivating, mentions the open claims, then sends the request', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Deactivate Kofi Asante' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Deactivate this account?' }));
    expect(dialog.getByText(/3 open claims stay assigned/)).toBeInTheDocument();
    expect(calls('POST')).toHaveLength(0);

    await user.click(dialog.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(calls('POST')).toHaveLength(1));
    expect(calls('POST')[0]?.[0]).toBe('/api/users/u-kofi/deactivate');
    expect(await screen.findByText(/was deactivated and signed out/)).toBeInTheDocument();
  });

  it("shows the server's reason when it refuses", async () => {
    const user = userEvent.setup();
    fakeServer({
      post: () =>
        reply(409, {
          error: { code: 'CONFLICT', message: 'There must always be one active administrator.' },
        }),
    });
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Deactivate Kofi Asante' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Deactivate this account?' }));
    await user.click(dialog.getByRole('button', { name: 'Deactivate' }));

    expect(
      await screen.findByText('There must always be one active administrator.'),
    ).toBeInTheDocument();
  });

  it('reactivates an account', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByText('Yaw Darko');

    await user.click(screen.getByRole('button', { name: 'Reactivate Yaw Darko' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Reactivate this account?' }));
    await user.click(dialog.getByRole('button', { name: 'Reactivate' }));

    await waitFor(() => expect(calls('POST')).toHaveLength(1));
    expect(calls('POST')[0]?.[0]).toBe('/api/users/u-yaw/reactivate');
    expect(await screen.findByText(/can sign in again/)).toBeInTheDocument();
  });

  it('resets a password and shows the new one once', async () => {
    const user = userEvent.setup();
    fakeServer({
      post: () => reply(200, { user: KOFI, temporaryPassword: 'Hdfn-7392-Pqrs' }),
    });
    renderPage();
    await screen.findByText('Kofi Asante');

    await user.click(screen.getByRole('button', { name: 'Reset password for Kofi Asante' }));
    const confirm = within(await screen.findByRole('dialog', { name: 'Reset this password?' }));
    await user.click(confirm.getByRole('button', { name: 'Reset password' }));

    expect(calls('POST')[0]?.[0]).toBe('/api/users/u-kofi/reset-password');
    const panel = within(await screen.findByRole('dialog', { name: 'New password' }));
    expect(panel.getByText('Hdfn-7392-Pqrs')).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Copy password' })).toBeInTheDocument();
  });
});
