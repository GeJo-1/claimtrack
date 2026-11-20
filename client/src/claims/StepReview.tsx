/**
 * ============================================================
 * FILE: client/src/claims/StepReview.tsx
 * PURPOSE: Step 4: add documents, check the answers, confirm, and submit.
 * USED BY: client/src/pages/ClaimWizardPage.tsx
 * HOW IT WORKS (plain English): 1) the document checklist for this claim type, with uploads
 *   2) a summary of the answers, each with a Change button 3) a warning, in plain words, if a
 *   required document is missing (submitting is still allowed; an officer may ask for it)
 *   4) if an ANSWER is missing, Submit is switched off and the page says exactly what to fill
 *   in 5) two tick-boxes (privacy notice, "this is true") checked with the same shared rule
 *   the server uses 6) Submit sends the claim; on success the page moves on to the
 *   celebration page, and any refusal is shown in plain words.
 * RELATED REQUIREMENT: Section 5.3 (review and submit); Act 843 (consent); Goal 4
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import {
  fieldErrorsFromZod,
  missingForSubmission,
  submitClaimSchema,
  type ClaimTypeCode,
  type FieldErrors,
  type MissingField,
} from '@claimtrack/shared';
import { Checkbox } from '@/components/Checkbox';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { api, messageFor } from '@/lib/api';
import { useApiData } from '@/lib/useApiData';
import { DocumentUploader } from './DocumentUploader';
import { ReviewAnswers } from './ReviewAnswers';
import { StepFooter } from './StepFooter';
import type { ClaimDocumentInfo, ClaimTypeInfo, DraftClaim } from './types';

// ------------------------------------------------------------
// SECTION 1: Wording for missing answers
// ------------------------------------------------------------
const FIELD_LABELS: Record<MissingField, string> = {
  policyNumber: 'Policy number',
  incidentDate: 'Date of the incident',
  incidentLocation: 'Where it happened',
  incidentDescription: 'What happened',
  vehicleRegistration: 'Vehicle registration',
  estimatedLossGhs: 'Estimated loss',
};
const STEP_OF_FIELD: Record<MissingField, number> = {
  policyNumber: 2,
  incidentDate: 2,
  incidentLocation: 2,
  incidentDescription: 3,
  vehicleRegistration: 3,
  estimatedLossGhs: 3,
};

// ------------------------------------------------------------
// SECTION 2: The step
// ------------------------------------------------------------
interface StepReviewProps {
  claim: DraftClaim;
  typeCode: ClaimTypeCode;
  onBack: () => void;
  onGoTo: (step: number) => void;
  onSubmitted: () => void;
}

/** Draws step 4. */
export function StepReview({ claim, typeCode, onBack, onGoTo, onSubmitted }: StepReviewProps) {
  const docs = useApiData<{ documents: ClaimDocumentInfo[] }>(`/claims/${claim.id}/documents`);
  const types = useApiData<{ claimTypes: ClaimTypeInfo[] }>('/claim-types');
  const [accepted, setAccepted] = useState(false);
  const [truthful, setTruthful] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const checklist =
    types.data?.claimTypes.find((type) => type.code === typeCode)?.requiredDocuments ?? [];
  const documents = docs.data?.documents ?? [];
  const missingAnswers = missingForSubmission(typeCode, claim);
  const missingDocuments = docs.data
    ? checklist.filter(
        (item) => item.isRequired && !documents.some((file) => file.requiredDocumentId === item.id),
      )
    : [];

  const check = submitClaimSchema.safeParse({
    acceptPrivacyNotice: accepted,
    confirmTruthful: truthful,
  });
  const errors: FieldErrors = check.success ? {} : fieldErrorsFromZod(check.error);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!check.success || missingAnswers.length > 0) return;
    setSubmitting(true);
    setProblem(null);
    try {
      await api.post(`/claims/${claim.id}/submit`, {
        acceptPrivacyNotice: true,
        confirmTruthful: true,
      });
      onSubmitted();
    } catch (error) {
      setProblem(messageFor(error));
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-10">
      {/* Part 1: documents */}
      <section aria-labelledby="documents-title">
        <h2 id="documents-title" className="mb-3 text-h3">
          Your documents
        </h2>
        {docs.loading || types.loading ? (
          <div role="status" aria-label="Loading your documents" className="grid gap-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : docs.error !== undefined ? (
          <ErrorState onRetry={docs.reload} />
        ) : (
          <DocumentUploader
            claimId={claim.id}
            checklist={checklist}
            documents={documents}
            onChanged={docs.reload}
          />
        )}
        {missingDocuments.length > 0 ? (
          <p className="mt-4 rounded-card bg-accent-500/15 p-4 text-sm">
            <strong>Not added yet:</strong> {missingDocuments.map((item) => item.name).join(', ')}.
            You can still submit. A claims officer may ask you for{' '}
            {missingDocuments.length === 1 ? 'it' : 'them'} later.
          </p>
        ) : null}
      </section>

      {/* Part 2: the answers */}
      <section aria-labelledby="answers-title">
        <h2 id="answers-title" className="mb-3 text-h3">
          Check your answers
        </h2>
        <ReviewAnswers claim={claim} onChange={onGoTo} />
        {missingAnswers.length > 0 ? (
          <div role="alert" className="mt-4 rounded-card border border-danger/40 bg-danger/10 p-4">
            <p className="flex items-center gap-2 font-semibold text-danger">
              <Icon name="warning" weight="duotone" />
              Some answers are still missing
            </p>
            <ul className="mt-2 grid gap-1">
              {missingAnswers.map((field) => (
                <li key={field}>
                  <button
                    type="button"
                    className="min-h-11 text-left font-semibold text-brand underline"
                    onClick={() => onGoTo(STEP_OF_FIELD[field])}
                  >
                    {FIELD_LABELS[field]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* Part 3: declarations and Submit */}
      <form noValidate onSubmit={(event) => void submit(event)} aria-labelledby="confirm-title">
        <h2 id="confirm-title" className="mb-3 text-h3">
          Confirm and submit
        </h2>
        <div className="grid gap-4">
          <Checkbox
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            label="I have read and accept the privacy notice."
            error={attempted ? errors.acceptPrivacyNotice?.[0] : undefined}
          />
          <details className="-mt-2 ml-9 text-sm text-ink/80">
            <summary className="cursor-pointer font-semibold text-brand">What this means</summary>
            <ul className="mt-2 grid list-disc gap-1 pl-5">
              <li>Your details and documents are used to handle this claim.</li>
              <li>Staff see them only as their role allows.</li>
              <li>Every time someone opens your claim or a document, it is recorded.</li>
            </ul>
          </details>
          <Checkbox
            checked={truthful}
            onChange={(event) => setTruthful(event.target.checked)}
            label="I confirm the information I have given is true and complete."
            error={attempted ? errors.confirmTruthful?.[0] : undefined}
          />
        </div>

        {problem ? (
          <p role="alert" className="mt-4 font-medium text-danger">
            {problem}
          </p>
        ) : null}

        <StepFooter
          onBack={onBack}
          nextLabel="Submit my claim"
          nextLoading={submitting}
          nextDisabled={missingAnswers.length > 0}
        />
      </form>
    </div>
  );
}
