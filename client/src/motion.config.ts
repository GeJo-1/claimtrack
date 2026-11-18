/**
 * ============================================================
 * FILE: client/src/motion.config.ts
 * PURPOSE: The ONE place that defines how things move: one easing curve,
 *          three durations and a few reusable animation presets.
 * USED BY: any component that animates (pages, lists, modals, trackers).
 * HOW IT WORKS (plain English): 1) EASE is the "feel" of every movement
 *   2) DURATION keeps every animation between 150 and 300 ms
 *   3) presets such as fadeUp are ready-made enter animations.
 *   Only transform (move/scale) and opacity are animated, because those are
 *   cheap for the browser, which matters on an average Android phone.
 *   Reduced-motion users are handled globally by <MotionConfig> in main.tsx.
 * RELATED REQUIREMENT: Section 6.2: Motion rules, defined once in motion.config.ts
 * ============================================================
 */

import type { Transition, Variants } from 'motion/react';

// ------------------------------------------------------------
// SECTION 1: Timing
// What it does: the single easing curve (fast start, soft landing) and durations in seconds.
// Why: identical timing everywhere makes the product feel designed, not assembled.
// ------------------------------------------------------------
export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const DURATION = {
  fast: 0.15, // small feedback: buttons, toggles, tooltips
  base: 0.2, // most things: fades, list items, modals
  slow: 0.3, // larger entrances: page sections, cards
} as const;

export const transition = {
  fast: { duration: DURATION.fast, ease: EASE },
  base: { duration: DURATION.base, ease: EASE },
  slow: { duration: DURATION.slow, ease: EASE },
} satisfies Record<string, Transition>;

// ------------------------------------------------------------
// SECTION 2: Presets (use with initial="hidden" animate="visible")
// ------------------------------------------------------------

/** Simple fade in. For subtle changes such as toasts' content. */
export const fade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: transition.base },
};

/** Fade in while rising 12px. For page sections and cards. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: transition.slow },
};

/** Fade in while growing from 96%. For modals and pop-overs. */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: transition.base },
};

/** Put on a parent so its children enter one after another, 60 ms apart. */
export const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};
