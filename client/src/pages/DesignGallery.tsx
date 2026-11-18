/**
 * ============================================================
 * FILE: client/src/pages/DesignGallery.tsx
 * PURPOSE: TEMPORARY page that shows every base component in every state.
 * USED BY: client/src/App.tsx. Removed before final hand-over.
 * HOW IT WORKS (plain English): lays out buttons, inputs, status pills, cards
 *   and icons in sections that fade in one after another, so we can
 *   check the design system in light and dark mode.
 * RELATED REQUIREMENT: Section 6.1: design system; Section 6.0 self-review rule
 * ============================================================
 */

import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { brand } from '@/brand.config';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { Input } from '@/components/Input';
import { LogoMark } from '@/components/LogoMark';
import { StatusPill, type ClaimStatus } from '@/components/StatusPill';
import { useTheme } from '@/hooks/useTheme';
import { fadeUp, stagger } from '@/motion.config';
import FeedbackShowcase from '@/pages/FeedbackShowcase';
import { ApiStatus } from '@/components/ApiStatus';

// ------------------------------------------------------------
// SECTION 1: Sample data
// ------------------------------------------------------------
const ALL_STATUSES: ClaimStatus[] = [
  'draft',
  'submitted',
  'underReview',
  'infoRequested',
  'assessment',
  'approved',
  'settled',
  'declined',
  'atRisk',
];
const SAMPLE_ICONS: IconName[] = ['motor', 'document', 'shield', 'bell', 'clock', 'user'];

// ------------------------------------------------------------
// SECTION 2: A titled section that fades up
// ------------------------------------------------------------
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <motion.section variants={fadeUp} className="mt-10">
      <h2 className="mb-4 text-h2">{title}</h2>
      {children}
    </motion.section>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------

/** Draws the whole gallery. */
export default function DesignGallery() {
  const { theme, toggleTheme } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  /** Pretends to save for 1.5 seconds so we can see the loading state. */
  function fakeSave(): void {
    setSaving(true);
    window.setTimeout(() => setSaving(false), 1500);
  }

  return (
    <div className="mesh-bg grain min-h-dvh">
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="visible"
        className="relative z-10 mx-auto max-w-5xl px-5 py-8 sm:px-8"
      >
        <motion.header variants={fadeUp} className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LogoMark size={36} />
            <span className="font-display text-h3 font-bold">{brand.name}</span>
          </div>
          <Button
            variant="secondary"
            icon={theme === 'dark' ? 'sun' : 'moon'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </motion.header>

        <motion.div variants={fadeUp} className="pt-12">
          <h1 className="max-w-2xl text-display">Design system</h1>
          <p className="mt-3 max-w-xl text-lg text-ink/70">
            Every component, in every state. Try Tab to see the focus ring.
          </p>
          <ApiStatus />
        </motion.div>

        <Section title="Buttons">
          <Card elevation="raised" hero className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="accent">Accent</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button size="lg" icon="arrowRight">
              Large with icon
            </Button>
            <Button loading={saving} onClick={fakeSave}>
              {saving ? 'Saving…' : 'Click to load'}
            </Button>
            <Button disabled>Disabled</Button>
          </Card>
        </Section>

        <Section title="Inputs">
          <Card elevation="raised" hero className="grid gap-5 sm:grid-cols-2">
            <Input
              label="Full name"
              placeholder="e.g. Ama Mensah"
              autoComplete="name"
              hint="As it appears on your ID."
            />
            <Input
              label="Phone number"
              type="tel"
              inputMode="tel"
              defaultValue="024"
              error="Enter a 10-digit Ghana phone number."
            />
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 10 characters"
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="grid size-11 place-items-center rounded-full text-ink hover:bg-ink/10"
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} />
                </button>
              }
            />
            <Input label="Disabled field" disabled defaultValue="Cannot edit" />
          </Card>
        </Section>

        <Section title="Status pills">
          <Card elevation="raised" hero className="flex flex-wrap gap-3">
            {ALL_STATUSES.map((status) => (
              <StatusPill key={status} status={status} />
            ))}
          </Card>
        </Section>

        <Section title="Cards and depth">
          <div className="grid gap-5 sm:grid-cols-3">
            <Card elevation="rest">
              <p className="font-semibold">Rest</p>
              <p className="text-ink/70">Calm, flat-ish surfaces.</p>
            </Card>
            <Card elevation="raised">
              <p className="font-semibold">Raised</p>
              <p className="text-ink/70">Cards that matter more.</p>
            </Card>
            <Card elevation="floating" tone="glass">
              <p className="font-semibold">Floating glass</p>
              <p className="text-ink/70">Menus and trays.</p>
            </Card>
          </div>
        </Section>

        <Section title="Icons">
          <Card elevation="raised" hero className="flex flex-wrap items-center gap-6">
            {SAMPLE_ICONS.map((name) => (
              <div key={name} className="flex items-center gap-3">
                <Icon name={name} size={28} />
                <Icon name={name} size={36} weight="duotone" className="text-brand" />
              </div>
            ))}
          </Card>
        </Section>

        <Section title="Feedback and states">
          <FeedbackShowcase />
        </Section>

        <p className="mt-12 text-center text-sm text-ink/70">Prototype – synthetic data</p>
      </motion.div>
    </div>
  );
}
