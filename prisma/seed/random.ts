/**
 * ============================================================
 * FILE: prisma/seed/random.ts
 * PURPOSE: A small random-number generator that is repeatable.
 * USED BY: prisma/seed/claims.ts and claimBuilder.ts.
 * HOW IT WORKS (plain English): 1) starting from the same "seed" number it always
 *   produces the same sequence 2) so the demo data is identical on every machine
 *   and tests can rely on it. (Math.random() would differ every run.)
 * RELATED REQUIREMENT: Section 11: dashboard totals must match seeded data
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: The generator
// ------------------------------------------------------------
export type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  float: (min: number, max: number) => number;
  chance: (probability: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
};

/** Takes a starting number; returns the generator functions (mulberry32 algorithm). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    float: (min, max) => next() * (max - min) + min,
    chance: (probability) => next() < probability,
    pick: (items) => {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) throw new Error('pick() needs a non-empty list');
      return item;
    },
  };
}
