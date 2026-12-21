/**
 * ============================================================
 * FILE: client/src/claims/InformationRequestPanel.test.tsx
 * PURPOSE: Proves the reply box shows what the officer asked, refuses an empty reply without
 *   calling the server, sends a good reply to the right address, and shows the server's reason
 *   when it refuses.
 * USED BY: "npm test".
 * HOW IT WORKING (plain English): draws the panel with a fake server and uses it the way a person
 *   would: reads the request, types, presses "Send reply".
 * RELATED REQUIREMENT: Section 5.3 (information requests); Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/Toast';
import { InformationRequestPanel } from './InformationRequestPanel';
import type { OpenInformationRequest } from './types';

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const REQUEST: OpenInformationRequest = {
  id: 'ir1',
  message: 'Please send the police report and two clear photos of the damage.',
  requestedItems: ['Police report', 'Two photos of the damage'],
  replyByDate: '2026-12-28T00:00:00.000Z',
  createdAt: '2026-12-21T09:00:00.000Z',
};

function renderPanel(onReplied = vi.fn()) {
  render(
    <ToastProvider>
      <InformationRequestPanel
        claimId="c1"
        request={REQUEST}
        documents={[]}
        totalDocuments={2}
        onFilesChanged={vi.fn()}
        onReplied={onReplied}
      />
    </ToastProvider>,
  );
  return { onReplied };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('InformationRequestPanel', () => {
  it('shows what the officer asked, what they need and when they hope to hear back', () => {
    renderPanel();
    expect(screen.getByRole('region', { name: 'Action needed' })).toBeInTheDocument();
    expect(screen.getByText(REQUEST.message)).toBeInTheDocument();
    expect(screen.getByText('Police report')).toBeInTheDocument();
    expect(screen.getByText('Two photos of the damage')).toBeInTheDocument();
    expect(screen.getByText(/Please reply by/)).toBeInTheDocument();
  });

  it('asks for a reply instead of calling the server when the box is empty', async () => {
    const { onReplied } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Please write your reply.');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onReplied).not.toHaveBeenCalled();
  });

  it('treats a reply of only spaces as empty', async () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText('Your reply'), { target: { value: '     ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Please write your reply.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the reply to the right request and tells the page it worked', async () => {
    fetchMock.mockResolvedValue(reply(200, { claim: { id: 'c1', status: 'UNDER_REVIEW' } }));
    const { onReplied } = renderPanel();

    fireEvent.change(screen.getByLabelText('Your reply'), {
      target: { value: '  The report and photos are attached.  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    await waitFor(() => expect(onReplied).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/claims/c1/information-requests/ir1/respond');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      response: 'The report and photos are attached.',
    });
  });

  it("shows the server's reason when the reply is refused, and keeps what was typed", async () => {
    fetchMock.mockResolvedValue(
      reply(409, {
        error: {
          code: 'CONFLICT',
          message: 'This request for information has already been answered.',
        },
      }),
    );
    const { onReplied } = renderPanel();

    fireEvent.change(screen.getByLabelText('Your reply'), { target: { value: 'My answer.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already been answered');
    expect(onReplied).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Your reply')).toHaveValue('My answer.');
  });
});
