/**
 * ============================================================
 * FILE: client/src/pages/AdminClaimTypesPage.test.tsx
 * PURPOSE: Proves the administrator's Claim types page lists the types, opens a checklist, edits a type's
 *   details, adds and edits checklist items, reorders them, removes them (except items that already have
 *   uploaded files) and switches a type on or off after a confirmation.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server that holds two claim types, then clicks and
 *   types like a person and checks what appears on screen and what was sent to the server. The server's own
 *   rules (duplicate names, the last active type, the 20-item limit) are proved in the API tests, so here the
 *   fake server only needs to show that the page displays a refusal kindly.
 * RELATED REQUIREMENT: Section 5.3 (claim types and document checklists); Goal 2 (accessibility)
 * ============================================================
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaimTypeSettingsResponse, ClaimTypeSettingsRow } from '@claimtrack/shared';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import AdminClaimTypesPage from './AdminClaimTypesPage';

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

const MOTOR: ClaimTypeSettingsRow = {
  id: 'ct-motor',
  code: 'MOTOR_OWN_DAMAGE',
  name: 'Motor: own damage',
  description: 'Damage to your own vehicle.',
  icon: 'motor',
  isActive: true,
  claimCount: 4,
  checklist: [
    {
      id: 'd-1',
      name: 'Police report',
      description: 'Signed by the officer',
      isRequired: true,
      fileCount: 2,
    },
    { id: 'd-2', name: 'Photos of damage', description: null, isRequired: true, fileCount: 0 },
    { id: 'd-3', name: 'Repair quotation', description: null, isRequired: false, fileCount: 0 },
  ],
};

const FIRE: ClaimTypeSettingsRow = {
  id: 'ct-fire',
  code: 'FIRE_PROPERTY',
  name: 'Fire and property',
  description: null,
  icon: 'fire',
  isActive: false,
  claimCount: 0,
  checklist: [],
};

type Answers = {
  post?: (url: string, body: unknown) => Response;
  put?: (url: string, body: unknown) => Response;
  del?: (url: string) => Response;
};

/** A fake server that serves the two types and answers the change requests. */
function fakeServer(answers: Answers = {}): void {
  fetchMock.mockImplementation((url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body) as unknown) : undefined;
    if (url === '/api/claim-type-settings' && method === 'GET')
      return Promise.resolve(
        reply(200, { claimTypes: [MOTOR, FIRE] } satisfies ClaimTypeSettingsResponse),
      );
    if (method === 'POST')
      return Promise.resolve(answers.post?.(url, body) ?? reply(200, { claimType: MOTOR }));
    if (method === 'PUT')
      return Promise.resolve(answers.put?.(url, body) ?? reply(200, { claimType: MOTOR }));
    if (method === 'DELETE')
      return Promise.resolve(answers.del?.(url) ?? reply(200, { claimType: MOTOR }));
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
        <AdminClaimTypesPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

/** Opens the checklist of the motor type. */
async function openMotorChecklist(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: 'Checklist (3) for Motor: own damage' }),
  );
  return screen.findByText('Police report');
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Claim types page: the list', () => {
  it('shows every type with its code, state and claim count', async () => {
    fakeServer();
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Claim types' }),
    ).toBeInTheDocument();
    const list = within(await screen.findByRole('region', { name: 'Claim types' }));
    expect(list.getByText('Motor: own damage')).toBeInTheDocument();
    expect(list.getByText('MOTOR_OWN_DAMAGE')).toBeInTheDocument();
    expect(list.getByText('On for new claims')).toBeInTheDocument();
    expect(list.getByText('Switched off')).toBeInTheDocument();
    expect(list.getByText(/4 claims use this type/)).toBeInTheDocument();
    expect(list.getByText(/No claims use this type yet/)).toBeInTheDocument();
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
    expect(await screen.findByText('Motor: own damage')).toBeInTheDocument();
  });

  it('opens and closes a checklist', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();

    const toggle = await screen.findByRole('button', {
      name: 'Checklist (3) for Motor: own damage',
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Police report')).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Police report')).toBeInTheDocument();
    expect(screen.getByText('Photos of damage')).toBeInTheDocument();
    expect(screen.getByText('Optional')).toBeInTheDocument();

    await user.click(toggle);
    expect(screen.queryByText('Police report')).not.toBeInTheDocument();
  });

  it('says so when a type asks for no documents', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Checklist (0) for Fire and property' }),
    );
    expect(await screen.findByText(/asks customers for no documents yet/)).toBeInTheDocument();
  });
});

describe('the Claim types page: editing the details', () => {
  it('checks the name before sending anything', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Edit details of Motor: own damage' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit details: Motor: own damage' }),
    );
    await user.clear(dialog.getByLabelText('Name'));
    await user.click(dialog.getByRole('button', { name: 'Save details' }));

    expect(dialog.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(calls('PUT')).toHaveLength(0);
  });

  it('sends the new words and redraws the card with what the server returns', async () => {
    const user = userEvent.setup();
    fakeServer({
      put: () =>
        reply(200, { claimType: { ...MOTOR, name: 'Motor damage', description: 'Your own car.' } }),
    });
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: 'Edit details of Motor: own damage' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit details: Motor: own damage' }),
    );
    await user.clear(dialog.getByLabelText('Name'));
    await user.type(dialog.getByLabelText('Name'), 'Motor damage');
    await user.clear(dialog.getByLabelText('Description (optional)'));
    await user.type(dialog.getByLabelText('Description (optional)'), 'Your own car.');
    await user.click(dialog.getByRole('button', { name: 'Save details' }));

    expect(calls('PUT')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor');
    expect(bodyOf(calls('PUT')[0])).toMatchObject({
      name: 'Motor damage',
      description: 'Your own car.',
    });
    expect(await screen.findByText('Motor damage')).toBeInTheDocument();
    expect(screen.getByText('Your own car.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('the Claim types page: the checklist', () => {
  it('adds an item and keeps the checklist open', async () => {
    const user = userEvent.setup();
    const added = {
      ...MOTOR,
      checklist: [
        ...MOTOR.checklist,
        {
          id: 'd-4',
          name: 'Driving licence',
          description: 'Front and back',
          isRequired: true,
          fileCount: 0,
        },
      ],
    };
    fakeServer({ post: () => reply(201, { claimType: added }) });
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Add item to Motor: own damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add an item to Motor: own damage' }),
    );
    await user.type(dialog.getByLabelText('Document name'), 'Driving licence');
    await user.type(dialog.getByLabelText('Hint (optional)'), 'Front and back');
    await user.click(dialog.getByRole('button', { name: 'Add item' }));

    expect(calls('POST')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor/documents');
    expect(bodyOf(calls('POST')[0])).toEqual({
      name: 'Driving licence',
      description: 'Front and back',
      isRequired: true,
    });
    expect(await screen.findByText('Driving licence')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Checklist (4) for Motor: own damage' }),
    ).toBeInTheDocument();
  });

  it('checks the item name before sending anything', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Add item to Motor: own damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add an item to Motor: own damage' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Add item' }));

    expect(dialog.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(calls('POST')).toHaveLength(0);
  });

  it("shows the server's message next to the name when the item already exists", async () => {
    const user = userEvent.setup();
    fakeServer({
      post: () =>
        reply(409, {
          error: {
            code: 'CONFLICT',
            message: 'Please check the highlighted fields.',
            fieldErrors: { name: ['This type already asks for a document with that name.'] },
          },
        }),
    });
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Add item to Motor: own damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add an item to Motor: own damage' }),
    );
    await user.type(dialog.getByLabelText('Document name'), 'Police report');
    await user.click(dialog.getByRole('button', { name: 'Add item' }));

    expect(
      await dialog.findByText(/already asks for a document with that name/),
    ).toBeInTheDocument();
  });

  it('edits an item and can make it optional', async () => {
    const user = userEvent.setup();
    const edited = {
      ...MOTOR,
      checklist: MOTOR.checklist.map((item) =>
        item.id === 'd-2' ? { ...item, name: 'Photos of the damage', isRequired: false } : item,
      ),
    };
    fakeServer({ put: () => reply(200, { claimType: edited }) });
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Edit Photos of damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit item: Photos of damage' }),
    );
    await user.clear(dialog.getByLabelText('Document name'));
    await user.type(dialog.getByLabelText('Document name'), 'Photos of the damage');
    await user.click(dialog.getByRole('combobox', { name: 'Is it required?' }));
    await user.click(await screen.findByRole('option', { name: 'Optional' }));
    await user.click(dialog.getByRole('button', { name: 'Save item' }));

    expect(calls('PUT')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor/documents/d-2');
    expect(bodyOf(calls('PUT')[0])).toMatchObject({
      name: 'Photos of the damage',
      isRequired: false,
    });
    expect(await screen.findByText('Photos of the damage')).toBeInTheDocument();
  });

  it('moves an item down by sending the whole new order', async () => {
    const user = userEvent.setup();
    fakeServer({
      put: (_url, body) => {
        const ids = (body as { ids: string[] }).ids;
        const ordered = ids.flatMap((id) => MOTOR.checklist.filter((item) => item.id === id));
        return reply(200, { claimType: { ...MOTOR, checklist: ordered } });
      },
    });
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Move down Police report' }));

    expect(calls('PUT')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor/documents/order');
    expect(bodyOf(calls('PUT')[0])).toEqual({ ids: ['d-2', 'd-1', 'd-3'] });
    await waitFor(() => {
      const names = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
      const police = names.findIndex((text) => text.startsWith('Police report'));
      const photos = names.findIndex((text) => text.startsWith('Photos of damage'));
      expect(photos).toBeLessThan(police);
    });
  });

  it('cannot move the first item up or the last item down', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await openMotorChecklist(user);

    expect(screen.getByRole('button', { name: 'Move up Police report' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down Repair quotation' })).toBeDisabled();
  });

  it('cannot remove an item that customers have uploaded files for', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await openMotorChecklist(user);

    expect(screen.getByText(/2 files uploaded, so it cannot be removed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Police report' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Photos of damage' })).toBeEnabled();
  });

  it('asks first, then removes the item', async () => {
    const user = userEvent.setup();
    const removed = { ...MOTOR, checklist: MOTOR.checklist.filter((item) => item.id !== 'd-3') };
    fakeServer({ del: () => reply(200, { claimType: removed }) });
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Remove Repair quotation' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this item?' }));
    expect(calls('DELETE')).toHaveLength(0);
    await user.click(dialog.getByRole('button', { name: 'Remove' }));

    expect(calls('DELETE')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor/documents/d-3');
    await waitFor(() => expect(screen.queryByText('Repair quotation')).not.toBeInTheDocument());
    expect(
      screen.getByRole('button', { name: 'Checklist (2) for Motor: own damage' }),
    ).toBeInTheDocument();
  });

  it('keeps the item when the removal is cancelled', async () => {
    const user = userEvent.setup();
    fakeServer();
    renderPage();
    await openMotorChecklist(user);

    await user.click(screen.getByRole('button', { name: 'Remove Repair quotation' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Remove this item?' }));
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    expect(calls('DELETE')).toHaveLength(0);
    expect(screen.getByText('Repair quotation')).toBeInTheDocument();
  });
});

describe('the Claim types page: switching a type on or off', () => {
  it('asks first, then switches the type off', async () => {
    const user = userEvent.setup();
    fakeServer({ post: () => reply(200, { claimType: { ...MOTOR, isActive: false } }) });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Switch off Motor: own damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Switch off this claim type?' }),
    );
    expect(calls('POST')).toHaveLength(0);
    await user.click(dialog.getByRole('button', { name: 'Switch off' }));

    expect(calls('POST')[0]?.[0]).toBe('/api/claim-type-settings/ct-motor/deactivate');
    expect(
      await screen.findByRole('button', { name: 'Switch on Motor: own damage' }),
    ).toBeInTheDocument();
  });

  it('switches a type on again', async () => {
    const user = userEvent.setup();
    fakeServer({ post: () => reply(200, { claimType: { ...FIRE, isActive: true } }) });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Switch on Fire and property' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Switch on this claim type?' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Switch on' }));

    expect(calls('POST')[0]?.[0]).toBe('/api/claim-type-settings/ct-fire/activate');
    expect(
      await screen.findByRole('button', { name: 'Switch off Fire and property' }),
    ).toBeInTheDocument();
  });

  it('shows a refusal kindly, such as the last active type', async () => {
    const user = userEvent.setup();
    fakeServer({
      post: () =>
        reply(409, {
          error: { code: 'CONFLICT', message: 'At least one claim type must stay switched on.' },
        }),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Switch off Motor: own damage' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Switch off this claim type?' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Switch off' }));

    expect(
      await screen.findByText(/At least one claim type must stay switched on/),
    ).toBeInTheDocument();
    // The card is unchanged: the type is still on.
    expect(
      screen.getByRole('button', { name: 'Switch off Motor: own damage' }),
    ).toBeInTheDocument();
  });
});
