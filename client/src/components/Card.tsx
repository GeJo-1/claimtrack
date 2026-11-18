/**
 * ============================================================
 * FILE: client/src/components/Card.tsx
 * PURPOSE: A rounded surface that groups related content.
 * USED BY: dashboards, claim cards, forms, panels.
 * HOW IT WORKS (plain English): 1) "solid" is the normal opaque card
 *   2) "glass" is frosted and see-through, for floating panels
 *   3) "elevation" picks one of three tinted shadows (rest, raised, floating)
 *   4) "hero" uses the larger 20px corners.
 * RELATED REQUIREMENT: Section 6.3: shape, depth and surface
 * ============================================================
 */

import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';

// ------------------------------------------------------------
// SECTION 1: Styles
// ------------------------------------------------------------
type Tone = 'solid' | 'glass';
type Elevation = 'rest' | 'raised' | 'floating';

const TONES: Record<Tone, string> = {
  solid: 'bg-card border border-line',
  glass: 'bg-card/90 backdrop-blur-xl border border-line',
};
const ELEVATIONS: Record<Elevation, string> = {
  rest: 'shadow-rest',
  raised: 'shadow-raised',
  floating: 'shadow-floating',
};

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface CardProps extends ComponentPropsWithRef<'div'> {
  tone?: Tone;
  elevation?: Elevation;
  hero?: boolean;
  /** Set false to remove the inner padding (for tables or images that touch the edge). */
  padded?: boolean;
}

/** A card container. */
export function Card({
  tone = 'solid',
  elevation = 'rest',
  hero = false,
  padded = true,
  className,
  ...rest
}: CardProps) {
  return (
    <div
      className={cn(
        hero ? 'rounded-hero' : 'rounded-card',
        TONES[tone],
        ELEVATIONS[elevation],
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...rest}
    />
  );
}
