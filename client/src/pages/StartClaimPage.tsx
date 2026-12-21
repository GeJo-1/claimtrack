/**
 * ============================================================
 * FILE: client/src/pages/StartClaimPage.tsx
 * PURPOSE: Step 1 of a NEW claim: choose the type, then start the draft.
 * USED BY: client/src/AppRoutes.tsx (at /claims/new).
 * HOW IT WORKING (plain English): 1) the claim types are loaded live from the server
 *   2) the types are real radio buttons drawn as cards, so keyboard and screen readers work
 *   3) choosing one shows the documents worth preparing 4) Continue creates the draft on the
 *   server and opens step 2 5) below, the person's unfinished claims can be continued or
 *   deleted; at the limit of 5 drafts, starting another is blocked with a clear reason.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard, step 1); Goal 2 (accessibility)
 * ============================================================
 */

import { useState } from 'react';
import { useNavigate } from 'react-router';
import { MAX_OPEN_DRAFTS } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Skeleton } from '@/components/Skeleton';
import { DocumentChecklist } from '@/claims/DocumentChecklist';
import { OpenDrafts } from '@/claims/OpenDrafts';
import { PageFrame } from '@/claims/PageFrame';
import type { ClaimListItem, ClaimTypeInfo } from '@/claims/types';
import { WizardProgress } from '@/claims/WizardProgress';
import { api, messageFor } from '@/lib/api';
import { claimTypeIcon } from '@/lib/claimTypeIcon';
import { cn } from '@/lib/cn';
import { useApiData } from '@/lib/useApiData';

/** Draws the start page. */
export default function StartClaimPage() {
  const navigate = useNavigate();
  const types = useApiData<{ claimTypes: ClaimTypeInfo[] }>('/claim-types');
  const claims = useApiData<{ claims: ClaimListItem[] }>('/claims');
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const drafts = (claims.data?.claims ?? []).filter((claim) => claim.status === 'DRAFT');
  const draftsFull = drafts.length >= MAX_OPEN_DRAFTS;
  const chosenType = types.data?.claimTypes.find((type) => type.code === selected);

  async function start() {
    if (selected === null) return;
    setCreating(true);
    setProblem(null);
    try {
      const result = await api.post<{ claim: { id: string } }>('/claims', { claimType: selected });
      void navigate(`/claims/${result.claim.id}/edit?step=2`);
    } catch (error) {
      setProblem(messageFor(error));
      setCreating(false);
    }
  }

  return (
    <PageFrame>
      <h1 className="text-h1">Start a claim</h1>
      <p className="mt-2 text-lg text-ink/70">
        A few guided steps. Your answers are saved as you go, so you can stop and come back any
        time.
      </p>

      <div className="mt-6">
        <WizardProgress current={1} reachable={1} />
      </div>

      <Card className="mt-6">
        {types.loading ? (
          <div role="status" aria-label="Loading claim types" className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
        ) : types.error !== undefined || types.data === undefined ? (
          <ErrorState onRetry={types.reload} />
        ) : (
          <fieldset>
            <legend className="mb-3 text-h3">What kind of claim is it?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {types.data.claimTypes.map((type) => {
                const chosen = selected === type.code;
                return (
                  <label key={type.code} className="block cursor-pointer">
                    <input
                      type="radio"
                      name="claimType"
                      value={type.code}
                      checked={chosen}
                      onChange={() => setSelected(type.code)}
                      className="peer sr-only"
                    />
                    <span
                      className={cn(
                        'flex h-full items-start gap-3 rounded-card border bg-card p-4 shadow-rest transition-shadow hover:shadow-raised',
                        'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                        chosen ? 'border-brand ring-2 ring-brand' : 'border-edge',
                      )}
                    >
                      <Icon
                        name={claimTypeIcon(type.icon)}
                        size={30}
                        weight="duotone"
                        className="shrink-0 text-brand"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{type.name}</span>
                        {type.description ? (
                          <span className="mt-0.5 block text-sm text-ink/70">
                            {type.description}
                          </span>
                        ) : null}
                      </span>
                      {chosen ? (
                        <Icon
                          name="check"
                          size={22}
                          weight="regular"
                          className="shrink-0 text-brand"
                        />
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {chosenType ? (
          <div className="mt-6 rounded-card bg-ink/5 p-4">
            <h2 className="text-base font-semibold">Documents worth having ready</h2>
            <p className="mb-3 mt-1 text-sm text-ink/70">You will add them in a later step.</p>
            <DocumentChecklist documents={chosenType.requiredDocuments} />
          </div>
        ) : null}

        <div className="mt-6 grid gap-3">
          {draftsFull ? (
            <p role="alert" className="font-medium text-danger">
              You already have {MAX_OPEN_DRAFTS} unfinished claims, the most allowed. Finish or
              delete one below to start another.
            </p>
          ) : null}
          {problem ? (
            <p role="alert" className="font-medium text-danger">
              {problem}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink/70">
              {selected === null ? 'Choose a type above to continue.' : ''}
            </p>
            <Button
              size="lg"
              icon="arrowRight"
              loading={creating}
              disabled={selected === null || draftsFull}
              className="w-full sm:w-auto"
              onClick={() => void start()}
            >
              Continue
            </Button>
          </div>
        </div>
      </Card>

      {drafts.length > 0 ? (
        <section aria-labelledby="drafts-title" className="mt-12">
          <h2 id="drafts-title" className="text-h3">
            Your unfinished claims
          </h2>
          <OpenDrafts drafts={drafts} onChanged={claims.reload} />
        </section>
      ) : null}
    </PageFrame>
  );
}
