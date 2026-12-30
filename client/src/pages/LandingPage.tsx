/**
 * ============================================================
 * FILE: client/src/pages/LandingPage.tsx
 * PURPOSE: The public front page: what the system is, how a claim flows, the claim types,
 *   and how data is protected.
 * USED BY: client/src/AppRoutes.tsx (at "/").
 * HOW IT WORKS (plain English): 1) a hero with the tagline, the 3D thread and two clear
 *   buttons 2) "how it works": the six steps of a claim 3) who uses it 4) claim types, loaded
 *   live from the server 5) how data is protected 6) a closing call to action. Sections slide
 *   in as you scroll (switched off for people who prefer less motion). The buttons adapt to
 *   whether and how the visitor is signed in. This is the CUSTOMER front page; claims staff have
 *   their own (/staff-portal), linked from the "who uses it" section.
 * RELATED REQUIREMENT: Goals 1 to 4; Section 6.3 (visual direction); Section 6.4 (mobile first)
 * ============================================================
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { useAuth } from '@/auth/AuthContext';
import { homeFor } from '@/auth/homeFor';
import { brand } from '@/brand.config';
import { Hero3D } from '@/components/hero/Hero3D';
import { Icon } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { transition } from '@/motion.config';
import { ClaimTypesSection } from './landing/ClaimTypesSection';
import { JOURNEY, PROTECTIONS, ROLES_INFO, type Point } from './landing/landingContent';

// ------------------------------------------------------------
// SECTION 1: Small building blocks
// ------------------------------------------------------------
function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={transition.base}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function SectionHeading({ id, title, intro }: { id: string; title: string; intro: string }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="text-h1">
        {title}
      </h2>
      <p className="mt-2 text-lg text-ink/70">{intro}</p>
    </div>
  );
}

function PointCard({ point, step }: { point: Point; step?: number }) {
  return (
    <li className="ct-surface rounded-card p-5 shadow-raised">
      <div className="flex items-center justify-between">
        <span className="ct-medal grid size-14 place-items-center rounded-full text-brand">
          <Icon name={point.icon} size={28} weight="duotone" accent />
        </span>
        {step !== undefined ? (
          <span aria-hidden="true" className="tabular font-mono text-sm font-semibold text-ink/60">
            Step {step}
          </span>
        ) : null}
      </div>
      <h3 className="mt-3">{point.title}</h3>
      <p className="mt-1 text-ink/70">{point.text}</p>
    </li>
  );
}

/** The two hero buttons, which depend on who is visiting. */
function HeroActions() {
  const { status, user } = useAuth();
  if (status === 'loading') return <div className="h-12" aria-hidden="true" />;
  if (user) {
    return (
      <LinkButton to={homeFor(user.role)} size="lg" icon="arrowRight">
        {user.role === 'CUSTOMER' ? 'Go to my claims' : 'Open my workspace'}
      </LinkButton>
    );
  }
  return (
    <>
      <LinkButton to="/register" size="lg" icon="arrowRight">
        Start a claim
      </LinkButton>
      <LinkButton to="/login" variant="secondary" size="lg">
        Sign in
      </LinkButton>
    </>
  );
}

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------

/** Draws the whole landing page. */
export default function LandingPage() {
  const { user } = useAuth();

  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:py-20">
        <div>
          <p className="font-semibold tracking-wide text-brand uppercase">
            Insurance claims, made traceable
          </p>
          <h1 className="mt-3 text-display">{brand.tagline}</h1>
          <p className="mt-4 max-w-xl text-lg text-ink/80">
            Submit a claim in a few guided steps, see exactly where it is at every moment, and
            always know what happens next.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <HeroActions />
          </div>
          <p className="mt-6 text-sm text-ink/70">
            A demonstration system. Please use made-up details only.
          </p>
        </div>
        <Hero3D />
      </section>

      {/* How it works */}
      <section
        aria-labelledby="how-it-works"
        id="how-it-works"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <Reveal>
          <SectionHeading
            id="how-it-works-title"
            title="Follow your claim from start to finish"
            intro="Six clear steps. At each one you can see what is happening, who is handling it and what comes next."
          />
        </Reveal>
        <Reveal>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {JOURNEY.map((point, index) => (
              <PointCard key={point.title} point={point} step={index + 1} />
            ))}
          </ol>
        </Reveal>
      </section>

      {/* Who uses it */}
      <section aria-labelledby="roles-title" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <Reveal>
          <SectionHeading
            id="roles-title"
            title="Built for everyone involved"
            intro="Each person sees what their role needs, and nothing more."
          />
        </Reveal>
        <Reveal>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLES_INFO.map((point) => (
              <PointCard key={point.title} point={point} />
            ))}
          </ul>
        </Reveal>
        <Reveal>
          <p className="mt-6 text-ink/80">
            Do you work for the insurer?{' '}
            <Link
              to="/staff-portal"
              className="font-semibold text-brand underline underline-offset-4"
            >
              Go to the staff portal
            </Link>
            .
          </p>
        </Reveal>
      </section>

      {/* Claim types */}
      <section
        id="claim-types"
        aria-labelledby="types-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <Reveal>
          <SectionHeading
            id="types-title"
            title="What can you claim for?"
            intro="Choose the type that fits. Each one lists the documents worth preparing, so nothing slows you down later."
          />
        </Reveal>
        <Reveal className="mt-8">
          <ClaimTypesSection />
        </Reveal>
      </section>

      {/* Your data */}
      <section
        id="your-data"
        aria-labelledby="data-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <Reveal>
          <SectionHeading
            id="data-title"
            title="Your information is protected"
            intro="Claims hold personal details, so protection is part of how the system is built, not an extra."
          />
        </Reveal>
        <Reveal>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {PROTECTIONS.map((point) => (
              <PointCard key={point.title} point={point} />
            ))}
          </ul>
        </Reveal>
      </section>

      {/* Closing call to action */}
      {user ? null : (
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-20 sm:px-6">
          <Reveal>
            <div className="rounded-hero bg-linear-to-b from-[color-mix(in_srgb,var(--brand-primary-900)_82%,var(--brand-primary-700))] to-primary-900 p-8 text-center text-on-primary shadow-floating sm:p-12">
              <h2 className="text-h1">Ready to see how it feels?</h2>
              <p className="mx-auto mt-2 max-w-xl text-on-primary/80">
                Create a free demo account and follow a claim from first answer to final decision.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <LinkButton to="/register" variant="accent" size="lg" icon="arrowRight">
                  Create an account
                </LinkButton>
              </div>
            </div>
          </Reveal>
        </section>
      )}
    </>
  );
}
