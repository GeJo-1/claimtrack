/**
 * ============================================================
 * FILE: client/src/pages/ClaimWizardPage.tsx
 * PURPOSE: The wizard for an existing draft claim: progress bar, the current step, delete.
 * USED BY: client/src/AppRoutes.tsx (at /claims/:id/edit).
 * HOW IT WORKS (plain English): 1) loads the claim; a claim that is missing or not yours says
 *   "not found" (the server never reveals which) 2) the step number lives in the web address
 *   (?step=3), so refresh and the browser's Back button work 3) with no step given, it opens at
 *   the first step not yet saved, which is how "resume" works 4) a step further than the saved
 *   progress cannot be opened 5) when the step changes, keyboard focus moves to its heading so
 *   screen readers announce it 6) a claim that was already submitted cannot be edited.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard, resume); Goal 2 (accessibility)
 * ============================================================
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { WIZARD_STEPS, isClaimTypeCode } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { PageFrame } from '@/claims/PageFrame';
import { StepDetails } from '@/claims/StepDetails';
import { StepFooter } from '@/claims/StepFooter';
import { StepIncident } from '@/claims/StepIncident';
import { StepType } from '@/claims/StepType';
import type { DraftClaim } from '@/claims/types';
import { WizardProgress } from '@/claims/WizardProgress';
import { api, messageFor } from '@/lib/api';
import { useApiData } from '@/lib/useApiData';
import { fadeUp } from '@/motion.config';

const HEADINGS = [
  'Your type of claim',
  'When and where did it happen?',
  'What happened?',
  'Review and submit',
];

// ------------------------------------------------------------
// SECTION 1: The editor (runs once the claim has loaded)
// ------------------------------------------------------------
function WizardEditor({ initial }: { initial: DraftClaim }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [claim, setClaim] = useState(initial);
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // The furthest step that may be opened: one past what is saved (the type is chosen at creation).
  const reachable = Math.min(WIZARD_STEPS.length, Math.max(claim.wizardStep, 1) + 1);
  const asked = Number(searchParams.get('step'));
  const current = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, reachable) : reachable;

  // When the step changes, move keyboard focus to its heading (not on the very first draw).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [current]);

  const typeCode = isClaimTypeCode(claim.claimType.code) ? claim.claimType.code : null;
  const patch = (changes: Partial<DraftClaim>) =>
    setClaim((previous) => ({ ...previous, ...changes }));
  const goTo = (step: number) => setSearchParams({ step: String(step) });

  async function removeDraft() {
    setDeleting(true);
    try {
      await api.del(`/claims/${claim.id}`);
      toast.success('Draft deleted.');
      void navigate('/claims');
    } catch (error) {
      toast.error(messageFor(error));
      setDeleting(false);
      setConfirming(false);
    }
  }

  // A claim that has been submitted can no longer be edited here.
  if (claim.status !== 'DRAFT') {
    return (
      <PageFrame>
        <EmptyState
          icon="check"
          title="This claim has already been submitted"
          description="It can no longer be edited. You can follow its progress from your claims."
          action={<LinkButton to="/claims">Go to my claims</LinkButton>}
        />
      </PageFrame>
    );
  }

  // A type code we do not recognise means the website and server are out of step.
  if (!typeCode) {
    return (
      <PageFrame>
        <ErrorState
          title="This type of claim is not recognised"
          description="Please go back to your claims and try again."
        />
      </PageFrame>
    );
  }

  // ----------------------------------------------------------
  // The step on screen
  // ----------------------------------------------------------
  let body: ReactNode;
  if (current === 1) {
    body = <StepType claim={claim} onNext={() => goTo(2)} />;
  } else if (current === 2) {
    body = (
      <StepIncident claim={claim} onSaved={patch} onBack={() => goTo(1)} onNext={() => goTo(3)} />
    );
  } else if (current === 3) {
    body = (
      <StepDetails
        claim={claim}
        typeCode={typeCode}
        onSaved={patch}
        onBack={() => goTo(2)}
        onNext={() => goTo(4)}
      />
    );
  } else {
    // Temporary: Step 4.5b replaces this with documents, the review screen and Submit.
    body = (
      <div>
        <p className="text-ink/80">
          Your answers are saved. In the next part of the build you will add your documents, review
          everything and submit.
        </p>
        <StepFooter onBack={() => goTo(3)} nextLabel="Submit (coming next)" nextDisabled />
      </div>
    );
  }

  return (
    <PageFrame>
      <p className="text-sm font-semibold uppercase tracking-wide text-brand">
        {claim.claimType.name} claim · Draft
      </p>
      <div className="mt-3">
        <WizardProgress current={current} reachable={reachable} onGo={goTo} />
      </div>

      <Card className="mt-6">
        <h1 ref={headingRef} tabIndex={-1} className="mb-5 text-h2 outline-none">
          {HEADINGS[current - 1] ?? ''}
        </h1>
        <motion.div key={current} variants={fadeUp} initial="hidden" animate="visible">
          {body}
        </motion.div>
      </Card>

      <div className="mt-4 text-center">
        <Button variant="ghost" onClick={() => setConfirming(true)}>
          Delete this draft
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Delete this draft?"
        message="This removes the draft and any documents you added to it. It cannot be undone."
        confirmLabel="Delete draft"
        tone="danger"
        loading={deleting}
        onConfirm={() => void removeDraft()}
        onCancel={() => setConfirming(false)}
      />
    </PageFrame>
  );
}

// ------------------------------------------------------------
// SECTION 2: The page (loads the claim, then hands over to the editor)
// ------------------------------------------------------------

/** Draws the wizard page. */
export default function ClaimWizardPage() {
  const { id = '' } = useParams();
  const data = useApiData<{ claim: DraftClaim }>(`/claims/${id}`);

  if (data.loading) {
    return (
      <PageFrame>
        <div role="status" aria-label="Loading your claim" className="grid gap-4">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </PageFrame>
    );
  }

  if (data.error !== undefined || data.data === undefined) {
    const missing = data.error?.status === 404;
    return (
      <PageFrame>
        {missing ? (
          <ErrorState
            title="We could not find that claim"
            description="It may have been deleted, or it may belong to someone else."
          />
        ) : (
          <ErrorState onRetry={data.reload} />
        )}
      </PageFrame>
    );
  }

  // "key" makes the editor start fresh if the address changes to a different claim.
  return <WizardEditor key={data.data.claim.id} initial={data.data.claim} />;
}
