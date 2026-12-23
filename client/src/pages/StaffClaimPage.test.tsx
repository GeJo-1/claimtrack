/**
 * ============================================================
 * FILE: client/src/pages/StaffClaimPage.test.tsx
 * PURPOSE: Proves the claim workspace shows the claim, offers only the actions allowed, and sends the right requests.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: the claim's facts appear; a person
 *   with no rights sees no action buttons and a reason; adding a note posts it and reloads; changing the
 *   status asks "are you sure?" first and then posts; a missing reason is explained without calling the server;
 *   a claim that does not exist gets a friendly page.
 * RELATED REQUIREMENT: Section 5.3 (claim workspace); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import type { WorkspaceClaim } from '@/staff/types';
import StaffClaimPage from './StaffClaimPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const NO_ACTIONS = {
  canTake: false,
  canWork: false,
  nextStatuses: [],
  canRequestInformation: false,
  canAddNote: false,
  canRecommend: false,
  canResolveDecision: false,
};

function makeClaim(overrides: Partial<WorkspaceClaim> = {}): WorkspaceClaim {
  return {
    id: 'c1',
    reference: 'CLM-2026-000101',
    status: 'UNDER_REVIEW',
    priority: 'HIGH',
    policyNumber: 'POL-77',
    incidentDate: '2026-12-01T00:00:00.000Z',
    incidentLocation: 'Accra',
    incidentDescription: 'A car hit my gate.',
    vehicleRegistration: 'GR-1234-20',
    estimatedLossGhs: '4500.00',
    createdAt: '2026-12-02T09:00:00.000Z',
    submittedAt: '2026-12-02T09:30:00.000Z',
    statusChangedAt: '2026-12-03T09:00:00.000Z',
    liabilityAdmittedAt: null,
    dischargeVoucherSignedAt: null,
    settlementRecordedAt: null,
    closedAt: null,
    claimType: { code: 'MOTOR_OWN_DAMAGE', name: 'Motor: own damage', icon: 'motor' },
    checklist: {
      items: [
        { id: 'r1', name: 'Police report', description: null, isRequired: true, fileCount: 0 },
        { id: 'r2', name: 'Photos of damage', description: null, isRequired: true, fileCount: 2 },
      ],
      completeness: { required: 2, received: 1, percent: 50 },
    },
    actions: { ...NO_ACTIONS, canWork: true, canAddNote: true, nextStatuses: ['ASSESSMENT'] },
    canViewAudit: false,
    auditHistory: [],
    customer: {
      id: 'u1',
      firstName: 'Kojo',
      lastName: 'Appiah',
      email: 'kojo@example.com',
      phone: null,
    },
    assignedOfficer: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' },
    documents: [
      {
        id: 'd1',
        originalName: 'damage-front.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 204800,
        createdAt: '2026-12-02T09:20:00.000Z',
        requiredDocumentId: 'r2',
        informationRequestId: null,
        uploadedBy: { firstName: 'Kojo', lastName: 'Appiah', role: 'CUSTOMER' },
      },
    ],
    events: [
      {
        id: 'e1',
        type: 'SUBMITTED',
        message: 'Claim submitted.',
        visibleToCustomer: true,
        fromStatus: null,
        toStatus: 'SUBMITTED',
        createdAt: '2026-12-02T09:30:00.000Z',
        actor: { firstName: 'Kojo', lastName: 'Appiah', role: 'CUSTOMER' },
      },
      {
        id: 'e2',
        type: 'NOTE_ADDED',
        message: 'A note was added.',
        visibleToCustomer: false,
        fromStatus: null,
        toStatus: null,
        createdAt: '2026-12-03T10:00:00.000Z',
        actor: { firstName: 'Kofi', lastName: 'Asante', role: 'CLAIMS_OFFICER' },
      },
    ],
    informationRequests: [],
    internalNotes: [
      {
        id: 'n1',
        body: 'Called the garage.',
        createdAt: '2026-12-03T10:00:00.000Z',
        author: { id: 'o1', firstName: 'Kofi', lastName: 'Asante' },
      },
    ],
    decisions: [],
    ...overrides,
  };
}

function serve(
  claim: WorkspaceClaim,
  extra?: (url: string, init?: RequestInit) => Response | undefined,
) {
  fetchMock.mockImplementation((url, init) => {
    const special = extra?.(url, init);
    if (special) return Promise.resolve(special);
    if (url === '/api/staff/claims/c1' && (init?.method ?? 'GET') === 'GET')
      return Promise.resolve(reply(200, { claim }));
    if (url === '/api/staff/claims/missing')
      return Promise.resolve(
        reply(404, { error: { code: 'NOT_FOUND', message: 'We could not find that claim.' } }),
      );
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

function renderPage(path = '/staff/claims/c1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <Routes>
          <Route path="/staff/claims/:id" element={<StaffClaimPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const posts = () =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => url);

// Some test browsers do not know how to open a <dialog>; this teaches them just enough.
beforeAll(() => {
  const dialog = HTMLDialogElement.prototype;
  if (typeof dialog.showModal !== 'function') {
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
  if (typeof dialog.close !== 'function') {
    dialog.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  }
});

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('StaffClaimPage', () => {
  it('shows the claim, its documents, history and notes', async () => {
    serve(makeClaim());
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Kofi Asante', { selector: 'p' })).toBeInTheDocument(); // handled by
    expect(screen.getByText('POL-77')).toBeInTheDocument();
    expect(screen.getByText('A car hit my gate.')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Required documents received' }),
    ).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('Missing')).toBeInTheDocument(); // the police report line
    expect(screen.getByText('damage-front.jpg')).toBeInTheDocument();
    expect(screen.getByText('Called the garage.')).toBeInTheDocument();
    expect(screen.getByText('Internal')).toBeInTheDocument();
    expect(screen.getByText('Customer sees this')).toBeInTheDocument();
    // Officers (no audit:view) do not get the audit log.
    expect(screen.queryByRole('heading', { name: 'Audit log' })).not.toBeInTheDocument();
  });

  it('offers no actions to someone who may not work on the claim, and says why', async () => {
    serve(makeClaim({ actions: NO_ACTIONS }));
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' });
    expect(
      screen.getByText('Only the officer handling this claim, or a supervisor, can make changes.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add note' })).not.toBeInTheDocument();
  });

  it('shows the audit log to people allowed to read it', async () => {
    serve(
      makeClaim({
        canViewAudit: true,
        auditHistory: [
          {
            id: 9,
            createdAt: '2026-12-03T10:00:00.000Z',
            action: 'CLAIM_ASSIGNED',
            actorLabel: 'Kwame Boateng',
            actorRole: 'SUPERVISOR',
            detail: 'Assigned to Kofi Asante',
          },
        ],
      }),
    );
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Audit log' })).toBeInTheDocument();
    expect(screen.getByText('CLAIM_ASSIGNED')).toBeInTheDocument();
  });

  it('adds a note, then reloads the claim', async () => {
    serve(makeClaim(), (url, init) =>
      url === '/api/staff/claims/c1/notes' && init?.method === 'POST'
        ? reply(201, { note: { id: 'n2' } })
        : undefined,
    );
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' });
    const loadsBefore = fetchMock.mock.calls.filter(
      ([url]) => url === '/api/staff/claims/c1',
    ).length;

    fireEvent.change(screen.getByLabelText('Add a note'), {
      target: { value: 'Spoke to the customer.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));

    await waitFor(() => expect(posts()).toContain('/api/staff/claims/c1/notes'));
    const sent = fetchMock.mock.calls.find(([url]) => url === '/api/staff/claims/c1/notes');
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ body: 'Spoke to the customer.' });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([url]) => url === '/api/staff/claims/c1').length,
      ).toBeGreaterThan(loadsBefore),
    );
  });

  it('refuses an empty note without calling the server', async () => {
    serve(makeClaim());
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' });

    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('asks before changing the status, then posts it', async () => {
    serve(makeClaim(), (url, init) =>
      url === '/api/staff/claims/c1/status' && init?.method === 'POST'
        ? reply(200, { claim: { id: 'c1' } })
        : undefined,
    );
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' });

    const update = screen.getByRole('button', { name: 'Update status' });
    expect(update).toBeDisabled();

    fireEvent.click(screen.getByRole('combobox', { name: 'Move this claim to' }));
    fireEvent.click(screen.getByRole('option', { name: 'Assessment' }));
    expect(update).toBeEnabled();
    fireEvent.click(update);

    const dialog = await screen.findByRole('dialog');
    expect(posts()).toHaveLength(0); // nothing sent until the person confirms
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change status' }));

    await waitFor(() => expect(posts()).toContain('/api/staff/claims/c1/status'));
    const sent = fetchMock.mock.calls.find(([url]) => url === '/api/staff/claims/c1/status');
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ toStatus: 'ASSESSMENT' });
  });

  it('explains a missing reason in the recommendation pop-up without calling the server', async () => {
    serve(
      makeClaim({
        status: 'ASSESSMENT',
        actions: { ...NO_ACTIONS, canWork: true, canRecommend: true },
      }),
    );
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'CLM-2026-000101' });

    fireEvent.click(screen.getByRole('button', { name: 'Recommend a decision' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Your recommendation' }));
    fireEvent.click(screen.getByRole('option', { name: 'Approve the claim' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to supervisor' }));

    expect(await within(dialog).findByText('Please write a reason.')).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('shows a friendly page when the claim does not exist', async () => {
    serve(makeClaim());
    renderPage('/staff/claims/missing');
    expect(await screen.findByText('We could not find that claim')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to the claims queue/ })).toHaveAttribute(
      'href',
      '/staff/claims',
    );
  });
});
