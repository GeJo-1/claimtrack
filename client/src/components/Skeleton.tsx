/**
 * ============================================================
 * FILE: client/src/components/Skeleton.tsx
 * PURPOSE: Grey placeholder shapes shown while real content is still loading.
 * USED BY: every page and list that fetches data.
 * HOW IT WORKS (plain English): 1) a soft shimmer sweeps across the shape
 *   2) you size it with normal classes, e.g. <Skeleton className="h-6 w-1/3" />
 *   3) hidden from screen readers (the page announces loading separately).
 *   Skeletons avoid blank white pages and stop the layout jumping when data arrives.
 * RELATED REQUIREMENT: Section 6.1 Skeleton; Section 6.4 skeleton loaders on slow networks
 * ============================================================
 */

import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: Components
// ------------------------------------------------------------

/** One placeholder block. Give it a height and width with classes. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton rounded-card', className)} />;
}

/** Several text-like lines; the last one is shorter, like a real paragraph. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('space-y-2.5', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cn('h-4', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}
