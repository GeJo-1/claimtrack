/**
 * ============================================================
 * FILE: client/src/components/Modal.tsx
 * PURPOSE: A pop-up window that sits above the page and asks for attention.
 * USED BY: "Request information", "Recommend decision", confirmations, previews.
 * HOW IT WORKS (plain English): 1) uses the browser's built-in <dialog>, which
 *   locks keyboard focus inside, closes on Esc and returns focus afterwards
 *   2) clicking the dimmed backdrop closes it 3) the panel fades and grows in
 *   4) an element marked data-autofocus gets focus first (safer for confirmations)
 *   5) the page behind stops scrolling while it is open.
 * RELATED REQUIREMENT: Section 6.1 Modal; Section 6.2 glass modals; accessibility
 * ============================================================
 */

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';
import { scaleIn } from '@/motion.config';
import { IconButton } from './IconButton';

// ------------------------------------------------------------
// SECTION 1: Sizes
// ------------------------------------------------------------
const WIDTHS = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface ModalProps {
  open: boolean;
  /** Called when the user presses Esc, clicks outside or clicks the X. */
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Buttons shown in a bar at the bottom. */
  footer?: ReactNode;
  size?: keyof typeof WIDTHS;
}

/** A modal dialog. The parent owns the "open" true/false state. */
export function Modal({ open, onClose, title, children, footer, size = 'md' }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Open or close the native dialog whenever "open" changes
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Stop the page behind from scrolling while the modal is open
  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dimmed backdrop lands on the <dialog> itself
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] overflow-visible border-0 bg-transparent p-0 text-ink',
        'backdrop:bg-primary-900/55 backdrop:backdrop-blur-sm',
        WIDTHS[size],
      )}
    >
      {open ? (
        <motion.div
          variants={scaleIn}
          initial="hidden"
          animate="visible"
          className="flex max-h-[85dvh] flex-col overflow-hidden rounded-hero border border-line bg-card/95 shadow-floating backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-4 p-5 pb-3 sm:p-6 sm:pb-3">
            <h2 id={titleId} className="text-h3">
              {title}
            </h2>
            <IconButton
              icon="close"
              label="Close dialog"
              onClick={onClose}
              className="-mr-2 -mt-2"
            />
          </div>
          <div className="overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
          {footer ? (
            <div className="flex flex-wrap justify-end gap-3 border-t border-line p-4 sm:px-6">
              {footer}
            </div>
          ) : null}
        </motion.div>
      ) : null}
    </dialog>
  );
}
