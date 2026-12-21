/**
 * ============================================================
 * FILE: client/src/pages/ClaimDetailPage.tsx
 * PURPOSE: One submitted claim: where it is, what it says, its documents and its timeline.
 * USED BY: client/src/AppRoutes.tsx (at /claims/:id).
 * HOW IT WORKING (plain English): 1) loads the claim and its documents; a claim that is missing
 *   or belongs to someone else shows "not found" (the server never says which) 2) a claim that
 *   is still a draft is sent to the wizard 3) the tracker and two plain sentences answer "where
 *   is it, and what happens next?" 4) a claim waiting for the customer shows the officer's request
 *   and a reply box at the top (see InformationRequestPanel); after the reply the claim is
 *   reloaded and the box disappears 5) the timeline lists everything that happened, newest first.
 * RELATED REQUIREMENT: Goal 1 (traceability); Section 5.2 (ownership); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { ClaimStatus } from '@claimtrack/shared';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { StatusPill } from '@/components/StatusPill';
import { ClaimTimeline } from '@/claims/ClaimTimeline';
import { InformationRequestPanel } from '@/claims/InformationRequestPanel';
import { ClaimTracker } from '@/claims/ClaimTracker';
import { Row } from '@/claims/ReviewAnswers';
import { STATUS_EXPLAINER } from '@/claims/statusJourney';
import type { ClaimDetail, ClaimDocumentInfo } from '@/claims/types';
import { formatBytes, formatDate, formatGhs } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';

const WIDTH = 'mx-auto grid w-full max-w-4xl gap-6';

/** Draws the claim page. */
export default function ClaimDetailPage() {
  const { id = '' } = useParams();
  const data = useApiData<{ claim: ClaimDetail }>(`/claims/${id}`);
  const docs = useApiData<{ documents: ClaimDocumentInfo[] }>(`/claims/${id}/documents`);

  // While the file list reloads (after adding a file) the reply box keeps showing the last list,
  // so it does not blink empty. (Setting state while drawing is allowed in this one-way pattern.)
  const [knownFiles, setKnownFiles] = useState<ClaimDocumentInfo[]>([]);
  const loadedFiles = docs.data?.documents;
  if (loadedFiles !== undefined && loadedFiles !== knownFiles) setKnownFiles(loadedFiles);

  if (data.loading) {
    return (
      <div role="status" aria-label="Loading your claim" className={WIDTH}>
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-44" />
        <Skeleton className="h-60" />
      </div>
    );
  }

  if (data.error !== undefined || data.data === undefined) {
    const missing = data.error?.status === 404;
    return (
      <div className={WIDTH}>
        {missing ? (
          <ErrorState
            title="We could not find that claim"
            description="It may not exist, or it may belong to someone else."
          />
        ) : (
          <ErrorState onRetry={data.reload} />
        )}
        <div className="text-center">
          <LinkButton to="/claims" variant="secondary">
            Back to my claims
          </LinkButton>
        </div>
      </div>
    );
  }

  const claim = data.data.claim;
  if (claim.status === 'DRAFT') return <Navigate to={`/claims/${claim.id}/edit`} replace />;

  const explainer = STATUS_EXPLAINER[claim.status];
  const openRequest = claim.informationRequests[0];
  const visited = claim.events.flatMap((event): ClaimStatus[] =>
    event.toStatus ? [event.toStatus] : [],
  );

  return (
    <div className={WIDTH}>
      <Link
        to="/claims"
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand"
      >
        <Icon name="arrowRight" className="rotate-180" />
        My claims
      </Link>

      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">
          {claim.claimType.name}
        </p>
        <h1 className="tabular mt-1 break-all font-mono text-h1">{claim.reference}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <StatusPill status={claim.status} />
          {claim.submittedAt ? (
            <span className="text-ink/70">Submitted {formatDate(claim.submittedAt)}</span>
          ) : null}
        </div>
      </header>

      <Card>
        <h2 className="mb-5 text-h3">Where your claim is</h2>
        <ClaimTracker status={claim.status} visited={visited} />
        <dl className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-ink/70">What is happening now</dt>
            <dd className="mt-0.5">{explainer.now}</dd>
          </div>
          <div>
            <dt className="font-semibold text-ink/70">What happens next</dt>
            <dd className="mt-0.5">{explainer.next}</dd>
          </div>
        </dl>
      </Card>

      {claim.status === 'INFORMATION_REQUESTED' ? (
        openRequest ? (
          <InformationRequestPanel
            claimId={claim.id}
            request={openRequest}
            documents={knownFiles.filter((file) => file.informationRequestId === openRequest.id)}
            totalDocuments={knownFiles.length}
            onFilesChanged={docs.reload}
            onReplied={() => {
              data.reload();
              docs.reload();
            }}
          />
        ) : (
          // Should not happen (the status and an open request change together), but never leave the
          // customer with a blank space if it does.
          <div
            role="region"
            aria-label="Action needed"
            className="rounded-card border-2 border-accent-500 bg-accent-500/10 p-4 sm:p-5"
          >
            <h2 className="flex items-center gap-2 text-h3">
              <Icon name="chat" weight="duotone" />
              Action needed
            </h2>
            <p className="mt-1">
              Your claim is waiting for your reply, but we could not load the request just now.
              Please try again in a moment.
            </p>
          </div>
        )
      ) : null}

      <Card>
        <h2 className="mb-4 text-h3">Claim details</h2>
        <dl className="grid gap-3">
          <Row label="Policy number" value={claim.policyNumber ?? ''} />
          <Row
            label="Date of the incident"
            value={claim.incidentDate ? formatDate(claim.incidentDate) : ''}
          />
          <Row label="Where it happened" value={claim.incidentLocation ?? ''} />
          {claim.vehicleRegistration ? (
            <Row label="Vehicle" value={claim.vehicleRegistration} />
          ) : null}
          <Row label="What happened" value={claim.incidentDescription ?? ''} />
          <Row
            label="Estimated loss"
            value={claim.estimatedLossGhs ? formatGhs(claim.estimatedLossGhs) : ''}
          />
        </dl>
      </Card>

      <Card>
        <h2 className="mb-4 text-h3">Documents</h2>
        {docs.loading ? (
          <Skeleton className="h-16" />
        ) : docs.error !== undefined || docs.data === undefined ? (
          <p className="text-ink/70">We could not load the documents just now.</p>
        ) : docs.data.documents.length === 0 ? (
          <p className="text-ink/70">No documents were added to this claim.</p>
        ) : (
          <ul className="grid gap-2">
            {docs.data.documents.map((file) => (
              <li
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-ink/5 px-3 py-2"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    name="document"
                    size={20}
                    weight="duotone"
                    className="shrink-0 text-brand"
                  />
                  <span className="min-w-0 wrap-break-word">
                    <span className="font-medium">{file.originalName}</span>
                    <span className="text-sm text-ink/70"> · {formatBytes(file.sizeBytes)}</span>
                    {file.informationRequestId ? (
                      <span className="ml-2 rounded-full bg-ink/10 px-2 py-0.5 text-xs font-semibold text-ink/70">
                        Sent with a reply
                      </span>
                    ) : null}
                  </span>
                </span>
                <a
                  href={`/api/claims/${claim.id}/documents/${file.id}/download`}
                  aria-label={`Download ${file.originalName}`}
                  className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-brand hover:bg-ink/5"
                >
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-5 text-h3">Timeline</h2>
        <ClaimTimeline events={claim.events} />
      </Card>
    </div>
  );
}
