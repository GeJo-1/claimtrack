/**
 * ============================================================
 * FILE: client/src/pages/StaffPortalPage.tsx
 * PURPOSE: The public landing page for claims officers and supervisors (the "staff portal").
 * USED BY: client/src/AppRoutes.tsx (at /staff-portal, inside PublicLayout with portal="staff").
 * HOW IT WORKS (plain English): 1) a calm, work-focused page (no 3D hero, nothing for customers to
 *   read) with one clear way in: the staff sign-in 2) what claims officers do 3) what supervisors do
 *   4) how the system keeps everyone accountable. Every line describes something the system really does.
 *   Staff accounts are created by an administrator, so there is no "create account" here. People who are
 *   already signed in are offered their workspace instead.
 * RELATED REQUIREMENT: Section 4 (roles); Goals 1 and 4 (traceability, accountability); Section 6.3
 * ============================================================
 */

import { useAuth } from '@/auth/AuthContext';
import { homeFor } from '@/auth/homeFor';
import { PORTAL_PAGES } from '@/auth/portals';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';

// ------------------------------------------------------------
// SECTION 1: The words on the page
// ------------------------------------------------------------
type Point = { icon: IconName; title: string; text: string };

const OVERVIEW: string[] = [
  'A claims queue and a workspace for every claim',
  'Information requests, notes and decision recommendations',
  'Supervisor approvals, deadlines and the audit trail',
];

const OFFICERS: Point[] = [
  {
    icon: 'search',
    title: 'Take a claim',
    text: 'Pick up a submitted claim from the queue and start the review.',
  },
  {
    icon: 'chat',
    title: 'Ask for what is missing',
    text: 'Send the customer a clear information request with a reply-by date.',
  },
  {
    icon: 'clipboard',
    title: 'Keep notes',
    text: 'Record internal notes so the next person sees the full story.',
  },
  {
    icon: 'seal',
    title: 'Recommend a decision',
    text: 'Prepare an approval or decline recommendation for a supervisor to confirm.',
  },
];

const SUPERVISORS: Point[] = [
  {
    icon: 'user',
    title: 'Assign the work',
    text: 'Give claims to officers and see who is handling what.',
  },
  {
    icon: 'seal',
    title: 'Confirm decisions',
    text: 'A person makes every final decision. Nothing is approved or declined automatically.',
  },
  {
    icon: 'clock',
    title: 'Watch the deadlines',
    text: 'The SLA monitor shows what is due and which claims are at risk.',
  },
  {
    icon: 'eye',
    title: 'Spot bottlenecks',
    text: 'See where claims slow down and which ones carry a flag.',
  },
  {
    icon: 'document',
    title: 'Reports and the audit log',
    text: 'Export reports and review the log of who did what, and when.',
  },
];

const ACCOUNTABILITY: Point[] = [
  {
    icon: 'shield',
    title: 'Access follows your role',
    text: 'You see only what your role allows, and the server checks this on every request.',
  },
  {
    icon: 'clipboard',
    title: 'Every action is recorded',
    text: 'Status changes, notes, decisions and downloads go into a log that cannot be edited.',
  },
  {
    icon: 'seal',
    title: 'People decide',
    text: 'The system tracks and reminds. Decisions are made by officers and supervisors.',
  },
  {
    icon: 'document',
    title: 'Documents stay private',
    text: 'Files are checked, stored privately and opened only through the system, and each viewing is logged.',
  },
];

// ------------------------------------------------------------
// SECTION 2: Small building blocks
// ------------------------------------------------------------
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

function PointCard({ point }: { point: Point }) {
  return (
    <li className="rounded-card border border-line bg-card p-5 shadow-rest">
      <Icon name={point.icon} size={30} weight="duotone" className="text-brand" />
      <h3 className="mt-3">{point.title}</h3>
      <p className="mt-1 text-ink/70">{point.text}</p>
    </li>
  );
}

/** The hero buttons, which depend on who is visiting. */
function HeroActions() {
  const { status, user } = useAuth();
  if (status === 'loading') return <div className="h-12" aria-hidden="true" />;
  if (user) {
    return (
      <LinkButton to={homeFor(user.role)} size="lg" icon="arrowRight">
        Open my workspace
      </LinkButton>
    );
  }
  return (
    <>
      <LinkButton to={PORTAL_PAGES.staff.loginPath} size="lg" icon="arrowRight">
        Sign in as staff
      </LinkButton>
      <LinkButton to="/" variant="secondary" size="lg">
        Customer site
      </LinkButton>
    </>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------

/** Draws the staff portal landing page. */
export default function StaffPortalPage() {
  const { user } = useAuth();

  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:py-20">
        <div>
          <p className="font-semibold tracking-wide text-brand uppercase">Claims staff portal</p>
          <h1 className="mt-3 text-display">Work every claim, on the record.</h1>
          <p className="mt-4 max-w-xl text-lg text-ink/80">
            For claims officers and supervisors. Work the queue, keep customers informed, and keep
            every decision and every step on record.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <HeroActions />
          </div>
          <p className="mt-6 text-sm text-ink/70">
            Staff accounts are created by an administrator; there is no self-registration. A
            demonstration system with synthetic data only.
          </p>
        </div>

        <Card hero elevation="raised">
          <h2 className="text-h3">In this portal</h2>
          <ul className="mt-4 grid gap-4">
            {OVERVIEW.map((line) => (
              <li key={line} className="flex items-start gap-3">
                <span className="ct-medal grid size-10 shrink-0 place-items-center rounded-full text-brand">
                  <Icon name="check" size={22} weight="duotone" accent />
                </span>
                <span className="pt-1.5">{line}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {/* Claims officers */}
      <section
        id="officers"
        aria-labelledby="officers-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <SectionHeading
          id="officers-title"
          title="Claims officers"
          intro="Move each claim from first review to a clear recommendation, with the customer kept informed."
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {OFFICERS.map((point) => (
            <PointCard key={point.title} point={point} />
          ))}
        </ul>
      </section>

      {/* Supervisors */}
      <section
        id="supervisors"
        aria-labelledby="supervisors-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <SectionHeading
          id="supervisors-title"
          title="Supervisors"
          intro="Everything an officer can do, plus the tools to assign work, decide and keep claims moving."
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SUPERVISORS.map((point) => (
            <PointCard key={point.title} point={point} />
          ))}
        </ul>
      </section>

      {/* Accountability */}
      <section
        id="accountability"
        aria-labelledby="accountability-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6"
      >
        <SectionHeading
          id="accountability-title"
          title="Built to be accountable"
          intro="Claims hold personal details, so every action is limited by role and leaves a record."
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {ACCOUNTABILITY.map((point) => (
            <PointCard key={point.title} point={point} />
          ))}
        </ul>
      </section>

      {/* Closing call to action */}
      {user ? null : (
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-20 sm:px-6">
          <div className="rounded-hero bg-primary-900 p-8 text-center text-on-primary shadow-floating sm:p-12">
            <h2 className="text-h1">Ready to pick up a claim?</h2>
            <p className="mx-auto mt-2 max-w-xl text-on-primary/80">
              Sign in with the account an administrator created for you.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <LinkButton
                to={PORTAL_PAGES.staff.loginPath}
                variant="accent"
                size="lg"
                icon="arrowRight"
              >
                Sign in as staff
              </LinkButton>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
