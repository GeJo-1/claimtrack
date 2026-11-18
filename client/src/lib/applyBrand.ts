/**
 * ============================================================
 * FILE: client/src/lib/applyBrand.ts
 * PURPOSE: Copies the colours from brand.config.ts into CSS variables on the page.
 * USED BY: client/src/main.tsx (runs once, before the first screen is drawn).
 * HOW IT WORKS (plain English): 1) loops through every colour in the brand
 *   config 2) sets a CSS variable such as "--brand-primary-500" for each.
 *   The stylesheet and Tailwind then use those variables.
 * RELATED REQUIREMENT: Section 6.1: brand configurable in ONE file
 * ============================================================
 */

import { brand } from '@/brand.config';

// ------------------------------------------------------------
// SECTION 1: Apply the brand
// What it does: writes every brand colour onto the <html> element as a CSS variable.
// Why: one config file can then drive the whole look without touching components.
// ------------------------------------------------------------

/** Sets all "--brand-*" CSS variables. Takes nothing, returns nothing. */
export function applyBrand(): void {
  const root = document.documentElement;
  const set = (name: string, value: string): void =>
    root.style.setProperty(`--brand-${name}`, value);

  const { primary, accent, ink, surface, status } = brand.colors;

  for (const [shade, hex] of Object.entries(primary)) set(`primary-${shade}`, hex);
  for (const [shade, hex] of Object.entries(accent)) set(`accent-${shade}`, hex);
  for (const [theme, hex] of Object.entries(ink)) set(`ink-${theme}`, hex);
  for (const [theme, colours] of Object.entries(surface)) {
    for (const [part, hex] of Object.entries(colours)) set(`surface-${theme}-${part}`, hex);
  }
  for (const [name, hex] of Object.entries(status)) set(`status-${name}`, hex);
}
