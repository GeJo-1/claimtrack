/**
 * ============================================================
 * FILE: client/src/lib/cn.ts
 * PURPOSE: Joins CSS class names together, skipping empty or false ones.
 * USED BY: every component that has conditional styling.
 * HOW IT WORKS (plain English): cn("a", isBig && "b") gives "a b" when
 *   isBig is true and just "a" when it is false.
 * RELATED REQUIREMENT: Section 6.1: reusable components
 * ============================================================
 */

import { clsx, type ClassValue } from 'clsx';

// ------------------------------------------------------------
// SECTION 1: The helper
// ------------------------------------------------------------

/** Takes any mix of class names/conditions; returns one class string. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
