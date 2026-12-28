/**
 * ============================================================
 * FILE: client/src/pages/AdminSettingsPage.test.tsx
 * PURPOSE: Proves the administrator's Settings page shows the deadline rules and holidays, checks entries
 *   before sending them, saves changes, restores the defaults into the boxes without saving, and edits and
 *   removes public holidays (after a confirmation).
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server that holds one set of rules and three
 *   holidays, then clicks and types like a person and checks what appears on screen and what was sent to the
 *   server. The server's own rules (unchanged saves, duplicate dates, the audit entries) are proved in the API
 *   tests, so here the fake server only needs to show that the page displays a refusal kindly.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, configurable; Section 8 (settings page); Goal 2 (accessibility)
 * ============================================================
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SettingsResponse, SlaRules } from '@claimtrack/shared';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import AdminSettingsPage from './AdminSettingsPage';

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

const DEFAULTS: SlaRules = {
  dischargeVoucherDays: 3,
  dischargeVoucherDayType: 'working',
  paymentWorkingDays: 5,
  amberWhenDaysLeft: 2,
  redWhenDaysLeft: 1,
  workingWeekdays: [1, 2, 3, 4, 5],
};

// The rules in force differ from the defaults, so "Restore the defaults" has something to do.
const RULES: SlaRules = {
  dischargeVoucherDays: 4,
  dischargeVoucherDayType: 'calendar',
  paymentWorkingDays: 6,
  amberWhenDaysLeft: 3,
  redWhenDaysLeft: 1,
  workingWeekdays: [1, 2, 3, 4, 5, 6],
};

const CHRISTMAS = { id: 'h-1', date: '2026-12-25', name: 'Christmas Day' };
const BOXING = { id: 'h-2', date: '2026-12-26', name: 'Boxing Day' };
const NEW_YEAR = { id: 'h-3', date: '2027-01-01', name: 'New Year’s Day' };

const SETTINGS: SettingsResponse = {
  rules: RULES,
  defaults: DEFAULTS,
  holidays: [CHRISTMAS, BOXING, NEW_YEAR],
};

type Answers = {
  put?: (url: string, body: unknown) => Response;
  del?: (url: string) => Response;
};

/** A fake server that serves the settings and answers the change requests. */
function fakeServer(answers: Answers = {}): void {
  fetchMock.mockImplementation((url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body) as unknown) : undefined;
    if (url === '/api/settings' && method === 'GET') return Promise.resolve(reply(200, SETTINGS));
    if (method === 'PUT') return Promise.resolve(answers.put?.(url, body) ?? reply(200, SETTINGS));
    if (method === 'DELETE') return Promise.resolve(answers.del?.(url) ?? reply(200, SETTINGS));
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
        <AdminSettingsPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

/** Replaces what is in a box with new text. */
async function typeInto(user: ReturnType<typeof userEvent.setup>, label: string, text: string) {
  const box = screen.getByLabelText(label);
  await user.clear(box);
  await user.type(box, text);
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Settings page: what it shows', () => {
  it('fills the boxes with the rules in force and writes them out in words', async () => {
    fakeServer();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Days to sign the discharge voucher')).toHaveValue('4');
    expect(screen.getByLabelText('Working days allowed for payment')).toHaveValue('6');
    expect(screen.getByLabelText('Amber when this many days are left')).toHaveValue('3');
    expect(screen.getByLabelText('Red when this many days are left')).toHaveValue('1');
    expect(screen.getByRole('combobox', { name: 'Count those days as' })).toHaveTextContent(
      'Calendar days',
    );

    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Sunday' })).toHaveAttribute('aria-pressed', 'false');

    expect(
      screen.getByText('Discharge voucher: 4 calendar days after liability is admitted.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Payment: 6 working days after the voucher is signed.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Working days are Monday, Tuesday, Wednesday, Thursday, Friday, Saturday; 3 public holidays are skipped.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save rules' })).toBeDisabled();
  });

  it('lists the holidays by year, each with its date in words', async () => {
    fakeServer();
    renderPage();

    const list = within(await screen.findByRole('region', { name: 'Public holidays' }));
    expect(list.getByRole('heading', { level: 3, name: /2026/ })).toBeInTheDocument();
    expect(list.getByRole('heading', { level: 3, name: /2027/ })).toBeInTheDocument();
    expect(list.getByText('Christmas Day')).toBeInTheDocument();
    expect(list.getByText(/25 Dec 2026/)).toBeInTheDocument();
    expect(list.getByText('New Year’s Day')).toBeInTheDocument();
  });

  it('offers to try again when the settings cannot be loaded', async () => {
    const user = userEvent.setup();
    fakeServer();
    // A one-off answer is used before the normal ones, so the first load fails and the retry works.
    fetchMock.mockResolvedValueOnce(
      reply(500, { error: { code: 'SERVER_ERROR', message: 'Oops.' } }),
    );
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Days to sign the discharge voucher')).toBeInTheDocument();
  });
});

describe('the Settings page: the deadline rules', () => {
  it('updates the written rules as numbers are typed, and enables Save', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await typeInto(user, 'Days to sign the discharge voucher', '5');
    expect(
      screen.getByText('Discharge voucher: 5 calendar days after liability is admitted.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/You have changes that are not saved yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save rules' })).toBeEnabled();
  });

  it('refuses something that is not a whole number, without calling the server', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await typeInto(user, 'Days to sign the discharge voucher', 'three');
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Enter a whole number/)).toBeInTheDocument();
    expect(calls('PUT')).toHaveLength(0);
  });

  it('refuses red that starts earlier than amber', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await typeInto(user, 'Red when this many days are left', '5');
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    expect(await screen.findByText(/Red cannot start earlier than amber/)).toBeInTheDocument();
    expect(calls('PUT')).toHaveLength(0);
  });

  it('needs at least one working day', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    expect(screen.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    expect(await screen.findByText('Choose at least one working day.')).toBeInTheDocument();
    expect(calls('PUT')).toHaveLength(0);
  });

  it('saves the new rules and shows what the server sends back', async () => {
    const user = userEvent.setup();
    const saved: SlaRules = {
      ...RULES,
      dischargeVoucherDays: 5,
      workingWeekdays: [1, 2, 3, 4, 5, 6, 7],
    };
    fakeServer({ put: () => reply(200, { ...SETTINGS, rules: saved }) });
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await typeInto(user, 'Days to sign the discharge voucher', '5');
    await user.click(screen.getByRole('button', { name: 'Sunday' }));
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    expect(calls('PUT')[0]?.[0]).toBe('/api/settings/sla-rules');
    expect(bodyOf(calls('PUT')[0])).toEqual({
      dischargeVoucherDays: 5,
      dischargeVoucherDayType: 'calendar',
      paymentWorkingDays: 6,
      amberWhenDaysLeft: 3,
      redWhenDaysLeft: 1,
      workingWeekdays: [1, 2, 3, 4, 5, 6, 7],
    });
    expect(await screen.findByText(/deadline rules were saved/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save rules' })).toBeDisabled());
    expect(screen.getByLabelText('Days to sign the discharge voucher')).toHaveValue('5');
  });

  it('fills the boxes with the defaults without saving anything', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await user.click(screen.getByRole('button', { name: 'Restore the defaults' }));

    expect(screen.getByLabelText('Days to sign the discharge voucher')).toHaveValue('3');
    expect(screen.getByLabelText('Working days allowed for payment')).toHaveValue('5');
    expect(screen.getByRole('combobox', { name: 'Count those days as' })).toHaveTextContent(
      'Working days',
    );
    expect(screen.getByRole('button', { name: 'Saturday' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(calls('PUT')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Save rules' })).toBeEnabled();
  });

  it("shows the server's message when it refuses the rules", async () => {
    const user = userEvent.setup();
    fakeServer({
      put: () =>
        reply(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check the highlighted fields.',
            fieldErrors: { paymentWorkingDays: ['Enter 60 or fewer.'] },
          },
        }),
    });
    renderPage();
    await screen.findByLabelText('Days to sign the discharge voucher');

    await typeInto(user, 'Days to sign the discharge voucher', '5');
    await user.click(screen.getByRole('button', { name: 'Save rules' }));

    expect(await screen.findByText('Enter 60 or fewer.')).toBeInTheDocument();
  });
});

describe('the Settings page: public holidays', () => {
  it('checks the form before adding a holiday', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Add holiday' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add a public holiday' }));
    await user.click(dialog.getByRole('button', { name: 'Add holiday' }));

    expect(dialog.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(calls('POST')).toHaveLength(0);
  });

  it('edits a holiday and redraws the list from what the server sends back', async () => {
    const user = userEvent.setup();
    fakeServer({
      put: (_url, body) =>
        reply(200, {
          ...SETTINGS,
          holidays: [{ ...CHRISTMAS, name: (body as { name: string }).name }, BOXING, NEW_YEAR],
        }),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Edit Christmas Day' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit holiday: Christmas Day' }),
    );
    await user.clear(dialog.getByLabelText('Name'));
    await user.type(dialog.getByLabelText('Name'), 'Christmas');
    await user.click(dialog.getByRole('button', { name: 'Save holiday' }));

    expect(calls('PUT')[0]?.[0]).toBe('/api/settings/holidays/h-1');
    expect(bodyOf(calls('PUT')[0])).toEqual({ date: '2026-12-25', name: 'Christmas' });
    expect(await screen.findByRole('button', { name: 'Edit Christmas' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the message next to the date when that date already has a holiday', async () => {
    const user = userEvent.setup();
    fakeServer({
      put: () =>
        reply(409, {
          error: {
            code: 'CONFLICT',
            message: 'Please check the highlighted fields.',
            fieldErrors: { date: ['There is already a public holiday on that date.'] },
          },
        }),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Edit Christmas Day' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit holiday: Christmas Day' }),
    );
    await user.type(dialog.getByLabelText('Name'), ' (observed)');
    await user.click(dialog.getByRole('button', { name: 'Save holiday' }));

    expect(await dialog.findByText(/already a public holiday on that date/)).toBeInTheDocument();
  });

  it('asks first, then removes a holiday', async () => {
    const user = userEvent.setup();
    fakeServer({ del: () => reply(200, { ...SETTINGS, holidays: [CHRISTMAS, NEW_YEAR] }) });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Remove Boxing Day' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this holiday?' }));
    expect(calls('DELETE')).toHaveLength(0);
    await user.click(dialog.getByRole('button', { name: 'Remove' }));

    expect(calls('DELETE')[0]?.[0]).toBe('/api/settings/holidays/h-2');
    await waitFor(() => expect(screen.queryByText('Boxing Day')).not.toBeInTheDocument());
    expect(screen.getByText('Christmas Day')).toBeInTheDocument();
  });

  it('keeps the holiday when the removal is cancelled', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Remove Boxing Day' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this holiday?' }));
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    expect(calls('DELETE')).toHaveLength(0);
    expect(screen.getByText('Boxing Day')).toBeInTheDocument();
  });
});
