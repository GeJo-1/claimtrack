/**
 * ============================================================
 * FILE: client/src/pages/StaffDocumentPage.test.tsx
 * PURPOSE: Proves the document viewer shows pictures and PDFs, moves between files and fails politely.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server and checks: a picture is shown from the
 *   staff file address with a download link and "next" link; its size can be switched; a PDF appears in a
 *   frame; a type that cannot be shown offers the download; a picture that fails to load says so; a missing
 *   file or claim gets a friendly page.
 * RELATED REQUIREMENT: Section 5.3 (document viewer); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceClaim, WorkspaceDocument } from '@/staff/types';
import StaffDocumentPage from './StaffDocumentPage';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function doc(overrides: Partial<WorkspaceDocument> = {}): WorkspaceDocument {
  return {
    id: 'd1',
    originalName: 'damage-front.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 204800,
    createdAt: '2026-12-02T09:20:00.000Z',
    requiredDocumentId: null,
    informationRequestId: null,
    uploadedBy: { firstName: 'Kojo', lastName: 'Appiah', role: 'CUSTOMER' },
    ...overrides,
  };
}

/** Only the parts of a claim this page reads; the rest is not needed here. */
function claimWith(documents: WorkspaceDocument[]): { claim: WorkspaceClaim } {
  return {
    claim: { id: 'c1', reference: 'CLM-2026-000101', documents } as unknown as WorkspaceClaim,
  };
}

function serve(body: { claim: WorkspaceClaim }) {
  fetchMock.mockImplementation((url) =>
    Promise.resolve(
      url === '/api/staff/claims/c1'
        ? reply(200, body)
        : reply(404, { error: { code: 'NOT_FOUND', message: 'We could not find that claim.' } }),
    ),
  );
}

function renderPage(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/staff/claims/:id/documents/:documentId" element={<StaffDocumentPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('StaffDocumentPage', () => {
  it('shows a picture from the staff file address, with download and next links', async () => {
    serve(
      claimWith([
        doc(),
        doc({ id: 'd2', originalName: 'police-report.pdf', mimeType: 'application/pdf' }),
      ]),
    );
    renderPage('/staff/claims/c1/documents/d1');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'damage-front.jpg' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'damage-front.jpg' })).toHaveAttribute(
      'src',
      '/api/staff/claims/c1/documents/d1/file',
    );
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute(
      'href',
      '/api/claims/c1/documents/d1/download',
    );
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Next/ })).toHaveAttribute(
      'href',
      '/staff/claims/c1/documents/d2',
    );
    expect(screen.queryByRole('link', { name: /Previous/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the claim' })).toHaveAttribute(
      'href',
      '/staff/claims/c1',
    );
  });

  it('switches a picture between fitting the width and its actual size', async () => {
    serve(claimWith([doc()]));
    renderPage('/staff/claims/c1/documents/d1');

    const toggle = await screen.findByRole('button', { name: 'Actual size' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Fit to width' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows a PDF in a frame', async () => {
    serve(claimWith([doc({ originalName: 'police-report.pdf', mimeType: 'application/pdf' })]));
    renderPage('/staff/claims/c1/documents/d1');

    const frame = await screen.findByTitle('Document: police-report.pdf');
    expect(frame).toHaveAttribute('src', '/api/staff/claims/c1/documents/d1/file');
  });

  it('offers the download when the type cannot be shown on screen', async () => {
    serve(claimWith([doc({ originalName: 'notes.txt', mimeType: 'text/plain' })]));
    renderPage('/staff/claims/c1/documents/d1');

    expect(await screen.findByText('This file type cannot be shown on screen')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download the file' })).toBeInTheDocument();
  });

  it('says so when a picture fails to load', async () => {
    serve(claimWith([doc()]));
    renderPage('/staff/claims/c1/documents/d1');

    fireEvent.error(await screen.findByRole('img', { name: 'damage-front.jpg' }));
    expect(await screen.findByText('This file could not be shown')).toBeInTheDocument();
  });

  it('gives a friendly page for a missing document or a missing claim', async () => {
    serve(claimWith([doc()]));
    const first = renderPage('/staff/claims/c1/documents/nope');
    expect(await screen.findByText('We could not find that document')).toBeInTheDocument();
    first.unmount();

    renderPage('/staff/claims/missing/documents/d1');
    expect(await screen.findByText('We could not find that claim')).toBeInTheDocument();
  });
});
