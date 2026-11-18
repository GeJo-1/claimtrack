/**
 * ============================================================
 * FILE: client/src/App.tsx
 * PURPOSE: TEMPORARY brand preview page. It proves fonts, colours, shadows and dark mode work.
 * USED BY: client/src/main.tsx. Replaced by real routes in Stage 1 (later steps) and Stage 4.
 * HOW IT WORKS (plain English): shows the logo, a headline, two buttons, the
 *   colour palette and the status colours, plus a light/dark switch.
 * RELATED REQUIREMENT: Section 6.3: visual direction
 * ============================================================
 */

import { brand } from '@/brand.config';
import { LogoMark } from '@/components/LogoMark';
import { useTheme } from '@/hooks/useTheme';

// ------------------------------------------------------------
// SECTION 1: Labels for the status swatches
// What it does: plain-English names for each status colour.
// Why: colour alone must never carry meaning, so every swatch has a text label.
// ------------------------------------------------------------
const STATUS_LABELS: Record<string, string> = {
  submitted: 'Submitted',
  underReview: 'Under review',
  infoRequested: 'Information requested',
  assessment: 'Assessment',
  settled: 'Settled',
  declined: 'Declined',
  atRisk: 'At risk',
};

// ------------------------------------------------------------
// SECTION 2: The preview page
// ------------------------------------------------------------

/** Draws the whole brand preview screen. */
export default function App() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="mesh-bg grain min-h-dvh">
      <div className="relative z-10 mx-auto max-w-5xl px-5 py-8 sm:px-8">
        {/* Header: logo and theme switch */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LogoMark size={36} />
            <span className="font-display text-h3 font-bold">{brand.name}</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-11 rounded-full border border-line bg-card px-5 text-sm font-semibold shadow-rest transition hover:shadow-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
          >
            {theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
          </button>
        </header>

        {/* Hero */}
        <section className="py-16 sm:py-24">
          <h1 className="max-w-2xl text-display">{brand.tagline}</h1>
          <p className="mt-5 max-w-xl text-lg opacity-80">
            Submit a claim, follow every step, and always know what happens next.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              className="min-h-12 rounded-full bg-primary-700 px-7 font-semibold text-on-primary shadow-raised transition hover:bg-primary-500 hover:shadow-floating focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
            >
              Submit a claim
            </button>
            <button
              type="button"
              className="min-h-12 rounded-full border border-line bg-card px-7 font-semibold shadow-rest transition hover:shadow-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
            >
              Track a claim
            </button>
          </div>
          <p className="mt-6 font-mono text-sm tabular opacity-70">
            Example reference: CLM-2026-000123
          </p>
        </section>

        {/* Colour palette */}
        <section className="rounded-hero border border-line bg-card p-6 shadow-raised">
          <h2 className="text-h2">Brand palette</h2>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
            {[
              ...Object.entries(brand.colors.primary).map(([k, v]) => ({
                id: `primary-${k}`,
                hex: v,
              })),
              ...Object.entries(brand.colors.accent).map(([k, v]) => ({
                id: `accent-${k}`,
                hex: v,
              })),
            ].map((swatch) => (
              <div key={swatch.id}>
                <div
                  className="h-16 rounded-card shadow-rest"
                  style={{ backgroundColor: `var(--brand-${swatch.id})` }}
                />
                <p className="mt-2 text-sm font-semibold">{swatch.id}</p>
                <p className="font-mono text-xs opacity-70">{swatch.hex}</p>
              </div>
            ))}
          </div>

          <h2 className="mt-8 text-h2">Status colours</h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {Object.entries(brand.colors.status).map(([key]) => (
              <li
                key={key}
                className="flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold"
              >
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{ backgroundColor: `var(--brand-status-${key})` }}
                />
                {STATUS_LABELS[key]}
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-10 text-center text-sm opacity-70">Prototype – synthetic data</p>
      </div>
    </div>
  );
}
