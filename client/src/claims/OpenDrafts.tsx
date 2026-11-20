/**
 * ============================================================
 * FILE: client/src/claims/OpenDrafts.tsx
 * PURPOSE: Lists the customer's unfinished claims, with Continue and Delete.
 * USED BY: client/src/pages/StartClaimPage.tsx
 * HOW IT WORKING (plain English): one card per draft showing its type, when it was started and
 *   how far it was saved. Continue opens the wizard where the person left off. Delete asks
 *   "Are you sure?" first (focus starts on Cancel), then removes the draft and its documents.
 * RELATED REQUIREMENT: Section 5.3 (resume a draft); Section 5.4 (deletion is audited by the server)
 * ============================================================
 */

import { useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LinkButton } from '@/components/LinkButton';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { ClaimListItem } from './types';

interface OpenDraftsProps {
  drafts: ClaimListItem[];
  /** Called after a draft is deleted, so the list can be loaded again. */
  onChanged: () => void;
}

/** Draws the list of unfinished claims. */
export function OpenDrafts({ drafts, onChanged }: OpenDraftsProps) {
  const toast = useToast();
  const [target, setTarget] = useState<ClaimListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    try {
      await api.del(`/claims/${target.id}`);
      toast.success('Draft deleted.');
      onChanged();
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setDeleting(false);
      setTarget(null);
    }
  }

  return (
    <>
      <ul className="mt-4 grid gap-3">
        {drafts.map((draft) => {
          const started = formatDate(draft.createdAt);
          return (
            <li key={draft.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{draft.claimType?.name ?? 'Unfinished claim'}</p>
                  <p className="text-sm text-ink/70">
                    Started {started} · saved up to step{' '}
                    {Math.min(Math.max(draft.wizardStep, 1), 3)} of 4
                  </p>
                </div>
                <div className="flex gap-2">
                  <LinkButton
                    to={`/claims/${draft.id}/edit`}
                    variant="secondary"
                    aria-label={`Continue the unfinished claim started ${started}`}
                  >
                    Continue
                  </LinkButton>
                  <Button
                    variant="ghost"
                    aria-label={`Delete the unfinished claim started ${started}`}
                    onClick={() => setTarget(draft)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={target !== null}
        title="Delete this draft?"
        message="This removes the draft and any documents you added to it. It cannot be undone."
        confirmLabel="Delete draft"
        tone="danger"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setTarget(null)}
      />
    </>
  );
}
