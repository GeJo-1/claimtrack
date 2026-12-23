/**
 * ============================================================
 * FILE: client/src/pages/StaffDocumentPage.tsx
 * PURPOSE: The document viewer: lets an officer or supervisor read an uploaded file on screen.
 * USED BY: client/src/AppRoutes.tsx (at /staff/claims/:id/documents/:documentId).
 * HOW IT WORKS (plain English): 1) loads the claim (to know its files, their order and its reference)
 *   2) pictures are drawn on the page ("Fit to width" or "Actual size"); PDFs are shown in a frame;
 *   any other type says it cannot be shown and offers the download 3) "Previous" and "Next" move
 *   through the claim's files 4) "Download" saves the file, "Open in a new tab" gives it the whole
 *   screen 5) every time the file is opened, the server writes an audit entry, so there is a
 *   record of who looked at what 6) a missing claim or file gets a friendly message, never a blank page.
 * RELATED REQUIREMENT: Section 5.3 (document viewer); Section 5.4 (audit of document access)
 * ============================================================
 */

import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { cn } from '@/lib/cn';
import { formatBytes, formatDateTime } from '@/lib/format';
import { fullName } from '@/staff/format';
import type { WorkspaceClaim, WorkspaceDocument } from '@/staff/types';
import { useStaffData } from '@/staff/useStaffData';

// ------------------------------------------------------------
// SECTION 1: What can be shown, and where the file comes from
// ------------------------------------------------------------
const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const PDF_TYPE = 'application/pdf';

const fileUrl = (claimId: string, documentId: string) =>
  `/api/staff/claims/${claimId}/documents/${documentId}/file`;
const downloadUrl = (claimId: string, documentId: string) =>
  `/api/claims/${claimId}/documents/${documentId}/download`;

/** The same look as our buttons, for links that leave the app (downloads, a new tab). */
const OUTSIDE_LINK =
  'ct-btn ct-btn--secondary inline-flex min-h-11 shrink-0 select-none items-center justify-center whitespace-nowrap px-4 font-semibold sm:px-5';

// ------------------------------------------------------------
// SECTION 2: The file itself
// What it does: draws a picture, a PDF, or a polite message. "key" on the caller resets the
//   picture's size choice and any error when another file is opened.
// ------------------------------------------------------------
function FileView({ claimId, doc }: { claimId: string; doc: WorkspaceDocument }) {
  const [actualSize, setActualSize] = useState(false);
  const [failed, setFailed] = useState(false);
  const download = (
    <a href={downloadUrl(claimId, doc.id)} className={OUTSIDE_LINK}>
      Download the file
    </a>
  );

  if (failed || !(IMAGE_TYPES.includes(doc.mimeType) || doc.mimeType === PDF_TYPE)) {
    return (
      <EmptyState
        icon="document"
        title={failed ? 'This file could not be shown' : 'This file type cannot be shown on screen'}
        description="You can still save it to your computer and open it there."
        action={download}
      />
    );
  }

  if (doc.mimeType === PDF_TYPE) {
    return (
      <iframe
        title={`Document: ${doc.originalName}`}
        src={fileUrl(claimId, doc.id)}
        className="h-[75dvh] w-full rounded-card border border-line bg-white"
      />
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <button
          type="button"
          aria-pressed={actualSize}
          onClick={() => setActualSize((value) => !value)}
          className="ct-btn ct-btn--ghost inline-flex min-h-11 items-center gap-2 px-4 font-semibold"
        >
          <Icon name="search" />
          {actualSize ? 'Fit to width' : 'Actual size'}
        </button>
      </div>
      <div
        tabIndex={0}
        aria-label="Picture, scrollable"
        className="max-h-[75dvh] overflow-auto rounded-card border border-line bg-well/60 p-2"
      >
        <img
          src={fileUrl(claimId, doc.id)}
          alt={doc.originalName}
          onError={() => setFailed(true)}
          className={cn('mx-auto rounded-sm', actualSize ? 'max-w-none' : 'h-auto max-w-full')}
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------
function Viewer({ claim, documentId }: { claim: WorkspaceClaim; documentId: string }) {
  const index = claim.documents.findIndex((doc) => doc.id === documentId);
  const doc = claim.documents[index];
  const back = `/staff/claims/${claim.id}`;

  if (!doc) {
    return (
      <EmptyState
        icon="document"
        title="We could not find that document"
        description="It may have been removed, or the link may be wrong."
        action={<LinkButton to={back}>Back to the claim</LinkButton>}
      />
    );
  }

  const previous = claim.documents[index - 1];
  const next = claim.documents[index + 1];

  return (
    <div className="grid gap-4">
      <div>
        <p className="eyebrow">Document · {claim.reference ?? 'Claim'}</p>
        <h1 className="text-h1 wrap-break-word">{doc.originalName}</h1>
        <p className="mt-1 text-ink/70">
          {formatBytes(doc.sizeBytes)} · sent by {fullName(doc.uploadedBy)} ·{' '}
          {formatDateTime(doc.createdAt)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LinkButton to={back} variant="secondary">
          Back to the claim
        </LinkButton>
        <a href={downloadUrl(claim.id, doc.id)} className={OUTSIDE_LINK}>
          Download
        </a>
        <a
          href={fileUrl(claim.id, doc.id)}
          target="_blank"
          rel="noopener noreferrer"
          className={OUTSIDE_LINK}
        >
          Open in a new tab
        </a>
        <nav aria-label="Other documents of this claim" className="ml-auto flex items-center gap-2">
          {previous ? (
            <Link
              to={`${back}/documents/${previous.id}`}
              className="ct-btn ct-btn--ghost inline-flex min-h-11 items-center gap-2 px-4 font-semibold"
            >
              <Icon name="arrowRight" className="rotate-180" />
              Previous
            </Link>
          ) : null}
          <p className="tabular text-sm text-ink/70">
            {index + 1} of {claim.documents.length}
          </p>
          {next ? (
            <Link
              to={`${back}/documents/${next.id}`}
              className="ct-btn ct-btn--ghost inline-flex min-h-11 items-center gap-2 px-4 font-semibold"
            >
              Next
              <Icon name="arrowRight" />
            </Link>
          ) : null}
        </nav>
      </div>

      <Card padded={false} className="p-3 sm:p-4">
        <FileView key={doc.id} claimId={claim.id} doc={doc} />
      </Card>
      <p className="text-sm text-ink/70">Opening a document is recorded in the audit log.</p>
    </div>
  );
}

export default function StaffDocumentPage() {
  const { id = '', documentId = '' } = useParams();
  const { data, error, reload } = useStaffData<{ claim: WorkspaceClaim }>(`/staff/claims/${id}`);

  if (data === undefined && error === undefined)
    return (
      <div role="status" aria-label="Loading the document">
        <Skeleton className="h-96" />
      </div>
    );

  if (data === undefined) {
    return error?.status === 404 ? (
      <EmptyState
        icon="document"
        title="We could not find that claim"
        description="It may not exist, or it may still be an unfinished draft."
        action={<LinkButton to="/staff/claims">Back to the claims queue</LinkButton>}
      />
    ) : (
      <ErrorState onRetry={reload} />
    );
  }

  return <Viewer claim={data.claim} documentId={documentId} />;
}
