/**
 * ============================================================
 * FILE: client/src/claims/DocumentUploader.test.tsx
 * PURPOSE: Proves uploads are checked on the device first and sent with the right checklist item.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the checklist with a fake server. A file of the wrong
 *   type is refused with a message and nothing is sent. A PDF is sent to the claim's document
 *   address along with the id of the checklist item it was added for.
 * RELATED REQUIREMENT: Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import { DocumentUploader } from './DocumentUploader';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CHECKLIST = [{ id: 'd1', name: 'Police report', isRequired: true }];

function renderUploader(onChanged = vi.fn()) {
  const view = render(
    <ToastProvider>
      <DocumentUploader claimId="c1" checklist={CHECKLIST} documents={[]} onChanged={onChanged} />
    </ToastProvider>,
  );
  const input = view.container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error('file input not found');
  return { input, onChanged };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('DocumentUploader', () => {
  it('refuses a file of the wrong type without sending anything', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { input } = renderUploader();

    await user.click(screen.getByRole('button', { name: 'Add a file for Police report' }));
    await user.upload(input, new File(['hello'], 'notes.txt', { type: 'text/plain' }));

    expect(await screen.findByText('Please choose a PDF, JPG or PNG file.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a PDF with the checklist item it was added for', async () => {
    fetchMock.mockResolvedValue(reply(201, { document: { id: 'x1' } }));
    const user = userEvent.setup();
    const { input, onChanged } = renderUploader();

    await user.click(screen.getByRole('button', { name: 'Add a file for Police report' }));
    await user.upload(
      input,
      new File(['%PDF-1.4 test'], 'report.pdf', { type: 'application/pdf' }),
    );

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/claims/c1/documents');
    expect(call?.[1]?.method).toBe('POST');
    const body = call?.[1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('requiredDocumentId')).toBe('d1');
    expect((body as FormData).get('file')).toHaveProperty('name', 'report.pdf');
  });
});
