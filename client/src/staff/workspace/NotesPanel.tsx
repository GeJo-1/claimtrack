/**
 * ============================================================
 * FILE: client/src/staff/workspace/NotesPanel.tsx
 * PURPOSE: Internal notes: staff write short notes about a claim that the customer never sees.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): 1) people who may add notes get a box (up to 2000 characters) and an "Add note"
 *   button 2) every note shows who wrote it and when, newest first 3) a note's text is never copied
 *   into the audit log, only the fact that a note was added, so private remarks stay private.
 * RELATED REQUIREMENT: Section 5.3 (internal notes); Act 843 (data minimisation)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import { addNoteSchema, NOTE_MAX_LENGTH } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Textarea } from '@/components/Textarea';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { fullName } from '../format';
import type { WorkspaceClaim } from '../types';
import { errorsFromApi, errorsFromIssues, type FormErrors } from './formErrors';
import { Panel } from './Panel';

export function NotesPanel({ claim, onChanged }: { claim: WorkspaceClaim; onChanged: () => void }) {
  const toast = useToast();
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const checked = addNoteSchema.safeParse({ body });
    if (!checked.success) {
      setErrors(errorsFromIssues(checked.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.post(`/staff/claims/${claim.id}/notes`, checked.data);
      toast.success('Note added.');
      setBody('');
      onChanged();
    } catch (error) {
      const fromServer = errorsFromApi(error);
      if (Object.keys(fromServer).length > 0) setErrors(fromServer);
      else toast.error(messageFor(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      id="notes"
      eyebrow="Staff only"
      title="Internal notes"
      aside={<p className="tabular text-sm text-ink/70">{claim.internalNotes.length} notes</p>}
    >
      {claim.actions.canAddNote ? (
        <form
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
          className="mb-5 grid gap-3"
        >
          <Textarea
            label="Add a note"
            hint="Only staff can see notes. The customer never does."
            limit={NOTE_MAX_LENGTH}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            error={errors.body}
            className="[&_textarea]:min-h-24"
          />
          <Button type="submit" variant="secondary" loading={busy} className="justify-self-start">
            Add note
          </Button>
        </form>
      ) : null}

      {claim.internalNotes.length === 0 ? (
        <p className="text-ink/70">No notes yet.</p>
      ) : (
        <ul className="grid gap-3">
          {claim.internalNotes.map((note) => (
            <li key={note.id} className="rounded-card border border-line bg-well/50 p-3">
              <p className="wrap-break-word whitespace-pre-wrap">{note.body}</p>
              <p className="mt-2 text-sm text-ink/70">
                {fullName(note.author)} ·{' '}
                <time dateTime={note.createdAt}>{formatDateTime(note.createdAt)}</time>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
