/**
 * ============================================================
 * FILE: client/src/staff/workspace/DocumentsPanel.tsx
 * PURPOSE: The document checklist (what is required and what has arrived) and the list of files.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): 1) a progress bar shows how many REQUIRED documents have at least
 *   one file, worked out by the server 2) each checklist line says "Received" or "Missing" in
 *   words and with an icon, never colour alone 3) below, every uploaded file is listed with its size,
 *   who sent it and when, and which checklist line (or information request) it belongs to.
 *   4) each file has "View" (opens the document viewer page, for pictures and PDFs) and "Download".
 * RELATED REQUIREMENT: Section 5.3 (documents and completeness score); Goal 2 (not colour alone)
 * ============================================================
 */

import { Link } from 'react-router';
import { Icon } from '@/components/Icon';
import { cn } from '@/lib/cn';
import { formatBytes, formatDateTime } from '@/lib/format';
import { fullName } from '../format';
import type { WorkspaceClaim, WorkspaceDocument } from '../types';
import { Panel } from './Panel';

/** File types the viewer can show on screen (the server enforces the same list). */
const VIEWABLE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

function whereFrom(doc: WorkspaceDocument, claim: WorkspaceClaim): string {
  if (doc.informationRequestId) return 'Reply to a request for information';
  const line = claim.checklist.items.find((item) => item.id === doc.requiredDocumentId);
  return line ? line.name : 'Other document';
}

export function DocumentsPanel({ claim }: { claim: WorkspaceClaim }) {
  const { items, completeness } = claim.checklist;

  return (
    <Panel
      id="documents"
      eyebrow="Evidence"
      title="Documents"
      aside={<p className="tabular text-sm text-ink/70">{claim.documents.length} files</p>}
    >
      {items.length > 0 ? (
        <>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <p className="font-semibold">Completeness</p>
            <p className="tabular text-sm">
              {completeness.received} of {completeness.required} required received (
              {completeness.percent}%)
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Required documents received"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completeness.percent}
            className="h-2.5 overflow-hidden rounded-full bg-well shadow-[var(--shadow-sunken)]"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-primary-500 to-primary-300"
              style={{ width: `${completeness.percent}%` }}
            />
          </div>

          <ul className="mt-4 grid gap-2">
            {items.map((item) => {
              const received = item.fileCount > 0;
              return (
                <li key={item.id} className="flex items-start gap-3">
                  <Icon
                    name={received ? 'check' : item.isRequired ? 'warning' : 'info'}
                    size={22}
                    weight="duotone"
                    className={cn(
                      'mt-0.5 shrink-0',
                      received
                        ? 'text-status-settled'
                        : item.isRequired
                          ? 'text-danger'
                          : 'text-ink/60',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium wrap-break-word">
                      {item.name}
                      {item.isRequired ? null : (
                        <span className="font-normal text-ink/70"> (optional)</span>
                      )}
                    </p>
                    <p className="text-sm text-ink/70">
                      {received
                        ? `Received: ${item.fileCount} ${item.fileCount === 1 ? 'file' : 'files'}`
                        : item.isRequired
                          ? 'Missing'
                          : 'Not provided'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      <div className={cn(items.length > 0 && 'mt-5 border-t border-line pt-4')}>
        <p className="ct-th mb-2">All files</p>
        {claim.documents.length === 0 ? (
          <p className="text-ink/70">The customer has not uploaded any files.</p>
        ) : (
          <ul className="grid gap-2">
            {claim.documents.map((doc) => (
              <li
                key={doc.id}
                className="flex items-start gap-3 rounded-card border border-line bg-well/50 px-3 py-2.5"
              >
                <Icon
                  name="document"
                  size={22}
                  weight="duotone"
                  accent
                  className="mt-0.5 shrink-0 text-brand"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium wrap-break-word">{doc.originalName}</p>
                  <p className="text-sm text-ink/70">
                    {whereFrom(doc, claim)} · {formatBytes(doc.sizeBytes)}
                  </p>
                  <p className="text-sm text-ink/70">
                    {fullName(doc.uploadedBy)} · {formatDateTime(doc.createdAt)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
                    {VIEWABLE_TYPES.includes(doc.mimeType) ? (
                      <Link
                        to={`/staff/claims/${claim.id}/documents/${doc.id}`}
                        aria-label={`View ${doc.originalName}`}
                        className="text-brand underline-offset-2 hover:underline"
                      >
                        View
                      </Link>
                    ) : null}
                    <a
                      href={`/api/claims/${claim.id}/documents/${doc.id}/download`}
                      aria-label={`Download ${doc.originalName}`}
                      className="text-brand underline-offset-2 hover:underline"
                    >
                      Download
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
