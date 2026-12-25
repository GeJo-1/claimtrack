/**
 * ============================================================
 * FILE: client/src/claims/DocumentUploader.tsx
 * PURPOSE: The document checklist with an upload button for each item, plus "other files".
 * USED BY: client/src/claims/StepReview.tsx (the checklist), and
 *   client/src/claims/InformationRequestPanel.tsx (files for a reply, with no checklist)
 * HOW IT WORKS (plain English): 1) one card per checklist item shows the files added for it,
 *   or "Not added yet" 2) "Add a file" opens the device's file picker (a phone offers the camera
 *   and gallery) 3) the file is checked on this device first (type, size), then sent to the
 *   server, which checks it again by looking INSIDE the file 4) a file can be downloaded again
 *   or removed while the claim is still a draft (or, for a reply, while that request is open)
 *   5) results are announced politely for screen readers 6) when "informationRequestId" is given,
 *   every file is sent as part of that request for information. The server's limits (5 MB, 15 files, PDF/JPG/PNG) are read from the shared package.
 * RELATED REQUIREMENT: Section 5.3 (document upload and checklist); Section 5.1 (secure files)
 * ============================================================
 */

import { useRef, useState, type ChangeEvent } from 'react';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_KINDS,
  MAX_DOCUMENTS_PER_CLAIM,
  MAX_UPLOAD_BYTES,
  extensionOf,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import type { ClaimDocumentInfo, RequiredDocumentInfo } from './types';

// ------------------------------------------------------------
// SECTION 1: A first, friendly check on the person's device
// What it does: catches the obvious problems before uploading. The server still re-checks all
//   of it (it reads the file's real contents), so this is only to be helpful and quick.
// ------------------------------------------------------------
const ACCEPTED_ENDINGS: string[] = Object.values(DOCUMENT_KINDS).flatMap((kind) => [
  ...kind.extensions,
]);

function checkFile(file: File): string | null {
  if (!ACCEPTED_ENDINGS.includes(extensionOf(file.name)))
    return 'Please choose a PDF, JPG or PNG file.';
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) return 'That file is larger than 5 MB.';
  return null;
}

// ------------------------------------------------------------
// SECTION 2: One checklist item and its files
// ------------------------------------------------------------
interface GroupProps {
  title: string;
  tag?: string;
  files: ClaimDocumentInfo[];
  claimId: string;
  busy: boolean;
  disabled: boolean;
  onAdd: () => void;
  onRemove: (file: ClaimDocumentInfo) => void;
}

function DocumentGroup({
  title,
  tag,
  files,
  claimId,
  busy,
  disabled,
  onAdd,
  onRemove,
}: GroupProps) {
  return (
    <li className="rounded-card border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {title}
            {tag ? (
              <span className="ml-2 rounded-full bg-ink/10 px-2 py-0.5 text-xs font-semibold text-ink/70">
                {tag}
              </span>
            ) : null}
          </p>
          {files.length === 0 ? <p className="mt-1 text-sm text-ink/70">Not added yet</p> : null}
        </div>
        <Button
          variant="secondary"
          loading={busy}
          disabled={disabled}
          // The spoken name must START WITH the words on the button, so voice control ("click Add
          // another") and screen readers agree with what people see.
          aria-label={
            files.length > 0 ? `Add another file for ${title}` : `Add a file for ${title}`
          }
          onClick={onAdd}
        >
          {files.length > 0 ? 'Add another' : 'Add a file'}
        </Button>
      </div>

      {files.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-ink/5 px-3 py-2"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="document" size={20} weight="duotone" className="shrink-0 text-brand" />
                <span className="min-w-0 wrap-break-word">
                  <span className="font-medium">{file.originalName}</span>
                  <span className="text-sm text-ink/70"> · {formatBytes(file.sizeBytes)}</span>
                </span>
              </span>
              <span className="flex items-center gap-1">
                <a
                  href={`/api/claims/${claimId}/documents/${file.id}/download`}
                  aria-label={`Download ${file.originalName}`}
                  className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-brand hover:bg-ink/5"
                >
                  Download
                </a>
                <Button
                  variant="ghost"
                  aria-label={`Remove ${file.originalName}`}
                  onClick={() => onRemove(file)}
                >
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 3: The whole uploader
// ------------------------------------------------------------
interface DocumentUploaderProps {
  claimId: string;
  checklist: RequiredDocumentInfo[];
  documents: ClaimDocumentInfo[];
  /** Called after an upload or removal, so the list can be loaded again. */
  onChanged: () => void;
  /** When given, every file is sent as part of this request for information. */
  informationRequestId?: string | undefined;
  /** How many documents the WHOLE claim holds, for the file limit (defaults to the files shown). */
  totalCount?: number | undefined;
  /** The title of the card for files that belong to no checklist item. */
  otherTitle?: string | undefined;
}

/** Draws the checklist and the "other files" card. */
export function DocumentUploader({
  claimId,
  checklist,
  documents,
  onChanged,
  informationRequestId,
  totalCount,
  otherTitle = 'Other supporting files',
}: DocumentUploaderProps) {
  const toast = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef<string | null>(null); // which checklist item the picker is for (null = other files)
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const full = (totalCount ?? documents.length) >= MAX_DOCUMENTS_PER_CLAIM;
  const checklistIds = new Set(checklist.map((item) => item.id));
  const extras = documents.filter(
    (file) => file.requiredDocumentId === null || !checklistIds.has(file.requiredDocumentId),
  );

  function choose(requiredDocumentId: string | null) {
    target.current = requiredDocumentId;
    setProblem(null);
    picker.current?.click();
  }

  async function onPicked(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const requiredDocumentId = target.current;
    input.value = ''; // so choosing the same file again still triggers this
    if (!file) return;

    const early = checkFile(file);
    if (early) {
      setProblem(early);
      return;
    }

    setBusyKey(requiredDocumentId ?? 'other');
    try {
      const form = new FormData();
      form.append('file', file);
      if (requiredDocumentId) form.append('requiredDocumentId', requiredDocumentId);
      if (informationRequestId) form.append('informationRequestId', informationRequestId);
      await api.post(`/claims/${claimId}/documents`, form);
      setNotice(`Added ${file.name}.`);
      onChanged();
    } catch (error) {
      setProblem(messageFor(error));
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(file: ClaimDocumentInfo) {
    setProblem(null);
    try {
      await api.del(`/claims/${claimId}/documents/${file.id}`);
      setNotice(`Removed ${file.originalName}.`);
      toast.success('File removed.');
      onChanged();
    } catch (error) {
      setProblem(messageFor(error));
    }
  }

  return (
    <div>
      <p className="mb-3 text-sm text-ink/70">
        PDF, JPG or PNG, up to 5 MB each, and up to {MAX_DOCUMENTS_PER_CLAIM} files. Files are
        checked, stored privately and shown only to people allowed to see them.
      </p>

      <ul className="grid gap-3">
        {checklist.map((item) => (
          <DocumentGroup
            key={item.id}
            title={item.name}
            tag={item.isRequired ? 'Required' : 'Optional'}
            files={documents.filter((file) => file.requiredDocumentId === item.id)}
            claimId={claimId}
            busy={busyKey === item.id}
            disabled={full || busyKey !== null}
            onAdd={() => choose(item.id)}
            onRemove={(file) => void remove(file)}
          />
        ))}
        <DocumentGroup
          title={otherTitle}
          files={extras}
          claimId={claimId}
          busy={busyKey === 'other'}
          disabled={full || busyKey !== null}
          onAdd={() => choose(null)}
          onRemove={(file) => void remove(file)}
        />
      </ul>

      {full ? (
        <p className="mt-3 text-sm font-medium text-danger">
          You have reached the limit of {MAX_DOCUMENTS_PER_CLAIM} files.
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 flex items-start gap-1.5 font-medium text-danger">
          <Icon name="warning" size={20} weight="duotone" className="mt-0.5 shrink-0" />
          {problem}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {notice}
      </p>

      <input
        ref={picker}
        type="file"
        accept={DOCUMENT_ACCEPT}
        className="hidden"
        onChange={(event) => void onPicked(event)}
      />
    </div>
  );
}
