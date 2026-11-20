/**
 * ============================================================
 * FILE: client/src/components/hero/heroSupport.ts
 * PURPOSE: Decides whether this device should get the 3D hero.
 * USED BY: client/src/components/hero/Hero3D.tsx
 * HOW IT WORKS (plain English): the 3D scene is a bonus, so it is switched on only when it is
 *   worth it: a wide screen (not a phone), no "data saver" setting, a device with at least 4
 *   processor cores, and working WebGL. Everyone else gets the flat illustration, which tells
 *   the same story and loads instantly.
 * RELATED REQUIREMENT: Section 6.2 (R3F on the landing hero only); Section 6.4 (performance)
 * ============================================================
 */

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Returns true if this device should load and show the 3D scene. */
export function shouldUse3D(): boolean {
  if (typeof window === 'undefined' || window.innerWidth < 768) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return false;
  if ((navigator.hardwareConcurrency ?? 4) < 4) return false;
  return hasWebGL();
}

/** Returns true if the person asked their device for less motion. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
