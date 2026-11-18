/**
 * ============================================================
 * FILE: client/src/components/ThreadLoader.tsx
 * PURPOSE: The branded loading indicator: an amber bead travelling along a thread.
 * USED BY: full-page loading, button-less waits such as uploads and sign-in.
 * HOW IT WORKS (plain English): 1) the bead slides back and forth (CSS in
 *   index.css, Section 7) 2) screen readers hear "Loading" through a hidden label.
 *   It echoes the "tracking thread" in the logo, tracker and timeline.
 * RELATED REQUIREMENT: Section 6.0: branded loading states and the thread motif
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The component
// ------------------------------------------------------------

/** A small branded loader. */
export function ThreadLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="inline-flex flex-col items-center gap-2">
      <div className="thread-loader" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
