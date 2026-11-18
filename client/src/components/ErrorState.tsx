/**
 * ============================================================
 * FILE: client/src/components/ErrorState.tsx
 * PURPOSE: A calm message when something fails to load, with a "Try again" button.
 * USED BY: any page or list whose data request fails.
 * HOW IT WORKS (plain English): shows a warning icon and plain English
 *   (never a technical error or stack trace) and, if given, a retry button.
 * RELATED REQUIREMENT: Section 6.1: every screen has an error state; no raw errors
 * ============================================================
 */

import { Button } from './Button';
import { EmptyState } from './EmptyState';

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------
interface ErrorStateProps {
  title?: string;
  description?: string;
  /** If given, a "Try again" button calls this. */
  onRetry?: () => void;
}

/** Draws the error state. */
export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this just now. Please check your connection and try again.',
  onRetry,
}: ErrorStateProps) {
  return (
    <EmptyState
      icon="warning"
      title={title}
      description={description}
      action={onRetry ? <Button onClick={onRetry}>Try again</Button> : undefined}
    />
  );
}
