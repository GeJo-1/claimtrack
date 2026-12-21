/**
 * ============================================================
 * FILE: client/src/pages/ClaimSubmittedPage.tsx
 * PURPOSE: The moment after submitting: the claim reference, what happens next, and where to go.
 * USED BY: client/src/AppRoutes.tsx (at /claims/:id/submitted).
 * HOW IT WORKS (plain English): 1) loads the claim from the server, so a refresh still works
 *   2) a claim that is somehow still a draft is sent back to the wizard 3) the brand "thread"
 *   draws itself and lands on an amber tick (still, for people who prefer less motion)
 *   4) the reference is large and can be copied 5) keyboard focus moves to the heading so
 *   screen readers announce the news 6) it only states things that are true: no promise about
 *   email, no invented time frames.
 * RELATED REQUIREMENT: Goal 1 (traceability: the reference is the key); Section 6.0 (delight)
 * ============================================================
 */

import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { PageFrame } from '@/claims/PageFrame';
import type { DraftClaim } from '@/claims/types';
import { formatDate } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';
import { EASE } from '@/motion.config';

const NEXT_STEPS = [
  'Your claim joins the review queue, and a claims officer is assigned.',
  'Every step is recorded against your reference, so you can always see where it is.',
  'If something is missing, you will be asked clearly. Nothing is decided automatically.',
];

// ------------------------------------------------------------
// SECTION 1: The thread animation
// ------------------------------------------------------------
function ThreadArrival() {
  const reduce = useReducedMotion();
  const seconds = reduce ? 0 : 1.1;
  return (
    <svg
      viewBox="0 0 320 110"
      aria-hidden="true"
      fill="none"
      className="mx-auto h-28 w-full max-w-sm text-brand"
    >
      <motion.path
        d="M20 80 C100 80 100 40 160 40 S230 20 290 30"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        initial={{ pathLength: reduce ? 1 : 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: seconds, ease: EASE }}
      />
      <circle cx="20" cy="80" r="8" className="fill-primary-300" />
      <circle cx="160" cy="40" r="8" className="fill-primary-300" />
      <motion.circle
        cx="290"
        cy="30"
        r="15"
        className="fill-accent-500"
        initial={{ scale: reduce ? 1 : 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: seconds, duration: reduce ? 0 : 0.3, ease: EASE }}
        style={{ transformOrigin: '290px 30px' }}
      />
      <path
        d="M283 30 l5 5 l9 -10"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary-900"
      />
    </svg>
  );
}

// ------------------------------------------------------------
// SECTION 2: The celebration
// ------------------------------------------------------------
function Celebration({ claim }: { claim: DraftClaim }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function copyReference() {
    try {
      await navigator.clipboard.writeText(claim.reference ?? '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copying can be blocked by the browser; the reference stays on screen to read.
    }
  }

  return (
    <PageFrame>
      <Card hero elevation="raised" className="text-center">
        <ThreadArrival />
        <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-h1 outline-none">
          Your claim has been submitted
        </h1>
        <p className="mt-2 text-ink/70">
          Keep this reference. It is how you and the team will find your claim.
        </p>

        {claim.reference ? (
          <>
            <p className="tabular mt-6 break-all font-mono text-2xl font-bold min-[400px]:text-3xl sm:text-4xl">
              {claim.reference}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <StatusPill status={claim.status} />
              {claim.submittedAt ? (
                <span className="text-sm text-ink/70">
                  Submitted {formatDate(claim.submittedAt)}
                </span>
              ) : null}
              <Button
                variant="secondary"
                icon={copied ? 'check' : 'document'}
                onClick={() => void copyReference()}
              >
                {copied ? 'Copied' : 'Copy reference'}
              </Button>
            </div>
            <p role="status" className="sr-only">
              {copied ? 'Reference copied.' : ''}
            </p>
          </>
        ) : null}

        <div className="mx-auto mt-8 max-w-md text-left">
          <h2 className="text-h3">What happens next</h2>
          <ol className="mt-3 grid gap-3">
            {NEXT_STEPS.map((text, index) => (
              <li key={text} className="flex items-start gap-3">
                <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-brand/15 text-sm font-bold text-brand">
                  {index + 1}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <LinkButton
            to={`/claims/${claim.id}`}
            size="lg"
            icon="arrowRight"
            className="w-full sm:w-auto"
          >
            Track this claim
          </LinkButton>
          <LinkButton to="/claims" size="lg" variant="secondary" className="w-full sm:w-auto">
            View my claims
          </LinkButton>
          <LinkButton to="/claims/new" size="lg" variant="secondary" className="w-full sm:w-auto">
            Start another claim
          </LinkButton>
        </div>
      </Card>
    </PageFrame>
  );
}

// ------------------------------------------------------------
// SECTION 3: The page
// ------------------------------------------------------------

/** Draws the page after a claim is submitted. */
export default function ClaimSubmittedPage() {
  const { id = '' } = useParams();
  const data = useApiData<{ claim: DraftClaim }>(`/claims/${id}`);

  if (data.loading) {
    return (
      <PageFrame>
        <div role="status" aria-label="Loading your claim" className="grid gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-40" />
        </div>
      </PageFrame>
    );
  }
  if (data.error !== undefined || data.data === undefined) {
    return (
      <PageFrame>
        <ErrorState onRetry={data.reload} />
      </PageFrame>
    );
  }
  if (data.data.claim.status === 'DRAFT') return <Navigate to={`/claims/${id}/edit`} replace />;

  return <Celebration claim={data.data.claim} />;
}
