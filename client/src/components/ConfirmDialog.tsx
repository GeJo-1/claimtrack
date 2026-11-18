/**
 * ============================================================
 * FILE: client/src/components/ConfirmDialog.tsx
 * PURPOSE: A "Are you sure?" pop-up for actions that are hard to undo.
 * USED BY: deleting drafts, deactivating users, declining claims, signing out.
 * HOW IT WORKS (plain English): 1) shows a short question with two buttons
 *   2) keyboard focus starts on CANCEL, so pressing Enter by accident is safe
 *   3) the confirm button can show a loading spinner while the action runs.
 * RELATED REQUIREMENT: Section 6.1 ConfirmDialog
 * ============================================================
 */

import type { ReactNode } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" gives the confirm button the red style. */
  tone?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A small confirmation dialog. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} data-autofocus>
            {cancelLabel}
          </Button>
          <Button variant={tone} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-ink/80">{message}</p>
    </Modal>
  );
}
