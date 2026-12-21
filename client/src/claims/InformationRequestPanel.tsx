/**
 * ============================================================
 * FILE: client/src/claims/InformationRequestPanel.tsx
 * PURPOSE: The "Action needed" box on the claim page: shows what the officer asked for and lets
 *   the customer reply, with files if they want.
 * USED BY: client/src/pages/ClaimDetailPage.tsx (only while the claim is "Information requested").
 * HOW IT WORKS (plain English): 1) shows the officer's message, the list of things they need and
 *   the date they hope to hear back by 2) a reply box (required, up to 2000 characters, with a
 *   live counter) 3) an optional file area: each file is uploaded straight away and linked to
 *   THIS request; the server checks every file by looking inside it 4) "Send reply" checks the
 *   reply on this device first, then sends it; if the server refuses (for example the request was
 *   already answered in another tab) the reason is shown beside the box and nothing is lost
 *   5) after a successful reply the page reloads the claim, which is now back in review, so this
 *   panel disappears by itself. It never says anything the system does not do: it does not
 *   promise a time for the officer's answer, and it says plainly that a sent reply cannot be edited.
 * RELATED REQUIREMENT: Section 5.3 (information requests); Goal 1 (traceability); Goal 2 (accessibility)
 * ============================================================
 */

import { useRef, useState } from 'react';
import { INFO_RESPONSE_MAX_LENGTH } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Textarea } from '@/components/Textarea';
import { useToast } from '@/components/Toast';
import { ApiError, api, messageFor } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { DocumentUploader } from './DocumentUploader';
import type { ClaimDocumentInfo, OpenInformationRequest } from './types';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface InformationRequestPanelProps {
  claimId: string;
  request: OpenInformationRequest;
  /** Only the files already added for THIS request. */
  documents: ClaimDocumentInfo[];
  /** How many files the whole claim holds (the limit counts all of them). */
  totalDocuments: number;
  /** Called after a file is added or removed, so the list can be loaded again. */
  onFilesChanged: () => void;
  /** Called after the reply was accepted, so the claim can be loaded again. */
  onReplied: () => void;
}

/** Draws the officer's request and the reply form. */
export function InformationRequestPanel({
  claimId,
  request,
  documents,
  totalDocuments,
  onFilesChanged,
  onReplied,
}: InformationRequestPanelProps) {
  const toast = useToast();
  const field = useRef<HTMLTextAreaElement>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);

  async function send(): Promise<void> {
    const text = reply.trim();
    // A first, friendly check on this device. The server checks it again.
    if (text.length === 0) {
      setError('Please write your reply.');
      field.current?.focus();
      return;
    }
    if (text.length > INFO_RESPONSE_MAX_LENGTH) {
      setError(`Your reply must be at most ${INFO_RESPONSE_MAX_LENGTH} characters.`);
      field.current?.focus();
      return;
    }

    setSending(true);
    setError(undefined);
    try {
      await api.post(`/claims/${claimId}/information-requests/${request.id}/respond`, {
        response: text,
      });
      toast.success('Your reply has been sent.');
      onReplied();
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? (problem.fieldErrors.response?.[0] ?? problem.message)
          : messageFor(problem),
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="region"
      aria-label="Action needed"
      className="rounded-card border-2 border-accent-500 bg-accent-500/10 p-4 sm:p-5"
    >
      <h2 className="flex items-center gap-2 text-h3">
        <Icon name="chat" weight="duotone" />
        Action needed
      </h2>
      <p className="mt-1">
        An officer has asked you for more information. Your claim is waiting for your reply.
      </p>

      {/* What the officer asked */}
      <div className="mt-4 rounded-card border-l-4 border-accent-500 bg-card p-4">
        <p className="text-sm font-semibold text-ink/70">The officer wrote</p>
        <p className="mt-1 whitespace-pre-line wrap-break-word">{request.message}</p>

        {request.requestedItems.length > 0 ? (
          <>
            <p className="mt-4 text-sm font-semibold text-ink/70">What they need from you</p>
            <ul className="mt-1 list-disc pl-5">
              {request.requestedItems.map((item) => (
                <li key={item} className="wrap-break-word">
                  {item}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {request.replyByDate ? (
          <p className="mt-4">
            Please reply by <strong>{formatDate(request.replyByDate)}</strong>.
          </p>
        ) : null}
      </div>

      {/* The reply */}
      <Textarea
        ref={field}
        className="mt-5"
        label="Your reply"
        hint="Answer what the officer asked. You can add files below."
        limit={INFO_RESPONSE_MAX_LENGTH}
        rows={5}
        value={reply}
        error={error}
        disabled={sending}
        onChange={(event) => {
          setReply(event.currentTarget.value);
          if (error) setError(undefined);
        }}
      />

      {/* The files */}
      <h3 className="mb-3 mt-6 text-base font-semibold">Files for your reply (optional)</h3>
      <DocumentUploader
        claimId={claimId}
        checklist={[]}
        documents={documents}
        onChanged={onFilesChanged}
        informationRequestId={request.id}
        totalCount={totalDocuments}
        otherTitle="Files for your reply"
      />

      {/* Send */}
      <p className="mt-6 text-sm text-ink/70">
        When you send your reply, the officer is told and your claim goes back into review. A reply
        cannot be edited after it is sent.
      </p>
      <Button
        size="lg"
        icon="send"
        loading={sending}
        className="mt-3 w-full sm:w-auto"
        onClick={() => void send()}
      >
        Send reply
      </Button>
    </div>
  );
}
