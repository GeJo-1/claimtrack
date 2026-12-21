/**
 * ============================================================
 * FILE: client/src/components/hero/Hero3D.tsx
 * PURPOSE: The landing page's hero picture: flat first, 3D when the device can handle it.
 * USED BY: client/src/pages/LandingPage.tsx
 * HOW IT WORKS (plain English): 1) the flat SVG thread shows immediately 2) if this device
 *   qualifies (see heroSupport.ts), the 3D scene is downloaded in the background and fades in
 *   over it 3) if anything about 3D fails, the flat picture simply stays 4) a small "example
 *   claim" card floats over the picture, clearly labelled as an example.
 * RELATED REQUIREMENT: Section 6.2 (hero); Section 6.4 (performance, graceful fallback)
 * ============================================================
 */

import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';
import { prefersReducedMotion, shouldUse3D } from './heroSupport';
import { ThreadIllustration } from './ThreadIllustration';

// The 3D code lives in its own file that is only downloaded when this runs.
const HeroScene = lazy(() => import('./HeroScene'));

// ------------------------------------------------------------
// SECTION 1: Safety net
// What it does: if the 3D scene throws (no GPU, a library mismatch), show nothing extra
//   instead of crashing the page; the flat picture is still there.
// ------------------------------------------------------------
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn('The 3D hero could not start; showing the flat picture instead.', error);
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ------------------------------------------------------------
// SECTION 2: The hero
// ------------------------------------------------------------

/** Draws the hero picture. */
export function Hero3D() {
  const frame = useRef<HTMLDivElement>(null);
  const [use3D] = useState(shouldUse3D);
  const [reducedMotion] = useState(prefersReducedMotion);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);

  // Pause drawing while the hero is off screen.
  useEffect(() => {
    const element = frame.current;
    if (!element || !use3D) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry?.isIntersecting ?? true),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [use3D]);

  return (
    <div
      ref={frame}
      className="relative aspect-[5/4] w-full overflow-hidden rounded-hero border border-line bg-card/50 shadow-raised backdrop-blur-sm sm:aspect-[4/3]"
    >
      <ThreadIllustration
        className={cn(
          'absolute inset-0 h-full w-full p-8 transition-opacity duration-700',
          ready && 'opacity-0',
        )}
      />

      {use3D ? (
        <SceneBoundary>
          <Suspense fallback={null}>
            <motion.div
              aria-hidden="true"
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
            >
              <HeroScene
                visible={visible}
                reducedMotion={reducedMotion}
                onReady={() => setReady(true)}
              />
            </motion.div>
          </Suspense>
        </SceneBoundary>
      ) : null}

      {/* An example only: this shows what a customer will see, with a made-up reference. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-card border border-line bg-card/90 px-4 py-3 text-sm shadow-raised sm:right-auto"
      >
        <span>
          <span className="tabular whitespace-nowrap font-mono font-semibold">CLM-2026-000042</span>
          <span className="text-ink/70"> · Example</span>
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <span className="size-2.5 rounded-full bg-status-assessment" />
          Assessment
        </span>
      </div>
    </div>
  );
}
