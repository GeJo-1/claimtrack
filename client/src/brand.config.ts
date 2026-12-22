/**
 * ============================================================
 * FILE: client/src/brand.config.ts
 * PURPOSE: The ONE place that defines the brand name, tagline and every colour.
 * USED BY: client/src/lib/applyBrand.ts (turns these values into CSS variables).
 * HOW IT WORKS (plain English): 1) holds plain values 2) at start-up they are
 *   copied into CSS variables 3) Tailwind classes such as "bg-primary-500" read
 *   those variables. To rebrand for a real insurer, change this file only.
 * RELATED REQUIREMENT: Section 6.1: brand configurable in ONE file; Section 6.3 colour tokens
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Brand identity
// What it does: the neutral placeholder name until the case insurer is confirmed.
// ------------------------------------------------------------
export const brand = {
  name: 'ClaimTrack',
  tagline: 'Claims you can actually follow.',

  // ------------------------------------------------------------
  // SECTION 2: Colour tokens
  // What it does: the full palette from the visual direction.
  // Why: components never hard-code hex values; they use these names.
  // ------------------------------------------------------------
  colors: {
    // Fresh lagoon teal: the confident main brand colour (900 = darkest, 100 = lightest).
    // 700 keeps white text readable on buttons; 500 and 300 are the bright, glowing tones.
    primary: { 900: '#0B4A52', 700: '#0E7C86', 500: '#13959F', 300: '#7FD8DC', 100: '#E2F8F8' },
    // Warm amber: used sparingly for highlights and key actions
    accent: { 500: '#F2A93B', 300: '#F8D08A' },
    // Text colour in each theme
    ink: { light: '#0E1B1F', dark: '#EBF5F6' },
    // Page background and card colours in each theme
    surface: {
      light: { canvas: '#F1F8F8', card: '#FFFFFF' },
      // Dark mode is a deep teal-slate, not near-black, with clear steps between page and card.
      dark: { canvas: '#12262C', card: '#1B3840' },
    },
    // Claim status colours (always shown with an icon AND a text label)
    status: {
      submitted: '#4C7CF0',
      underReview: '#0E8F9A',
      infoRequested: '#F2A93B',
      assessment: '#8B6CF0',
      settled: '#2FA66A',
      declined: '#D9534F',
      atRisk: '#E5484D',
    },
  },
} as const;
