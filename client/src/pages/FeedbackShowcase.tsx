/**
 * ============================================================
 * FILE: client/src/pages/FeedbackShowcase.tsx
 * PURPOSE: TEMPORARY demo of modals, toasts, loaders, empty and error states.
 * USED BY: client/src/pages/DesignGallery.tsx. Removed before final hand-over.
 * HOW IT WORKS (plain English): buttons open the dialogs and fire the toasts
 *   so we can test them by mouse and by keyboard.
 * RELATED REQUIREMENT: Section 6.1: design system; loading, empty and error states
 * ============================================================
 */

import { useState } from 'react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Modal } from '@/components/Modal';
import { Skeleton, SkeletonText } from '@/components/Skeleton';
import { ThreadLoader } from '@/components/ThreadLoader';
import { useToast } from '@/components/Toast';

// ------------------------------------------------------------
// SECTION 1: The page section
// ------------------------------------------------------------

/** Draws the demo controls and example states. */
export default function FeedbackShowcase() {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  /** Pretends to delete for 1.2 seconds, then closes and shows a toast. */
  function confirmDelete(): void {
    setDeleting(true);
    window.setTimeout(() => {
      setDeleting(false);
      setConfirmOpen(false);
      toast.success('Draft deleted.');
    }, 1200);
  }

  return (
    <div className="grid gap-5">
      <Card elevation="raised" hero className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setModalOpen(true)}>
          Open modal
        </Button>
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Delete draft…
        </Button>
        <Button
          variant="secondary"
          onClick={() => toast.success('Claim saved. Your reference is CLM-2026-000123.')}
        >
          Success toast
        </Button>
        <Button
          variant="secondary"
          onClick={() => toast.error('We could not upload that file. Please try again.')}
        >
          Error toast
        </Button>
        <Button
          variant="secondary"
          onClick={() => toast.info('A claims officer has been assigned to your claim.')}
        >
          Info toast
        </Button>
      </Card>

      <div className="grid gap-5 sm:grid-cols-2">
        <Card elevation="raised" hero className="space-y-4">
          <p className="font-semibold">Loading</p>
          <Skeleton className="h-6 w-1/3" />
          <SkeletonText lines={3} />
          <div className="flex justify-center pt-2">
            <ThreadLoader />
          </div>
        </Card>
        <EmptyState
          icon="document"
          title="No claims yet"
          description="When you submit a claim, you can follow every step of it here."
          action={<Button icon="arrowRight">Start a new claim</Button>}
        />
      </div>

      <ErrorState onRetry={() => toast.info('Retrying…')} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Request more information"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Send request</Button>
          </>
        }
      >
        <p className="text-ink/80">
          Press Esc, click outside, or use the X to close this. Press Tab: focus stays inside the
          window.
        </p>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this draft?"
        message="This unfinished claim and its uploaded files will be removed. This cannot be undone."
        confirmLabel="Delete draft"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
