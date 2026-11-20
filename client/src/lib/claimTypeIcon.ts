/**
 * ============================================================
 * FILE: client/src/lib/claimTypeIcon.ts
 * PURPOSE: Turns the icon key stored with a claim type ("fire") into one of our icons.
 * USED BY: the landing page and (later) the claim wizard.
 * HOW IT WORKS (plain English): a small lookup; anything unknown gets a plain document icon,
 *   so a new claim type can never break a screen.
 * RELATED REQUIREMENT: Section 6.2 (Phosphor icons only, through one Icon component)
 * ============================================================
 */

import type { IconName } from '@/components/Icon';

const ICON_FOR_KEY: Record<string, IconName> = {
  motor: 'motor',
  fire: 'fire',
  theft: 'theft',
  marine: 'marine',
  accident: 'accident',
  liability: 'liability',
};

/** Takes the claim type's icon key (may be missing); returns the icon to draw. */
export function claimTypeIcon(key: string | null | undefined): IconName {
  return (key && ICON_FOR_KEY[key]) || 'document';
}
