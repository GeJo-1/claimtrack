/**
 * ============================================================
 * FILE: client/src/test/setup.ts
 * PURPOSE: Prepares every website test.
 * USED BY: Vitest (listed in client/vite.config.ts).
 * HOW IT WORKS (plain English): adds friendly checks such as "is this on the screen?" and
 *   cleans the pretend page between tests so one test cannot affect the next.
 * RELATED REQUIREMENT: Section 9 (tests)
 * ============================================================
 */

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom has no IntersectionObserver; this quiet stand-in lets scroll animations load in tests.
class QuietIntersectionObserver {
  observe(): void {
    /* does nothing in tests */
  }
  unobserve(): void {
    /* does nothing in tests */
  }
  disconnect(): void {
    /* does nothing in tests */
  }
  takeRecords(): [] {
    return [];
  }
}
globalThis.IntersectionObserver =
  QuietIntersectionObserver as unknown as typeof IntersectionObserver;
