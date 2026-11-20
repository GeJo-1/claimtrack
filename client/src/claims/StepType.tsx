/**
 * ============================================================
 * FILE: client/src/claims/StepType.tsx
 * PURPOSE: Step 1 of an existing draft: shows the claim type that was chosen.
 * USED BY: client/src/pages/ClaimWizardPage.tsx
 * HOW IT WORKING (plain English): the type is chosen on the start page, when the draft is
 *   created. It cannot be changed afterwards, because the questions and the document list
 *   depend on it, so this step only shows it, with the documents to prepare. To pick another
 *   type, the person deletes the draft and starts again.
 * RELATED REQUIREMENT: Section 5.3 (claim types); Section 5.1 (a claim's type is fixed)
 * ============================================================
 */

import { Icon } from '@/components/Icon';
import { claimTypeIcon } from '@/lib/claimTypeIcon';
import { useApiData } from '@/lib/useApiData';
import { DocumentChecklist } from './DocumentChecklist';
import { StepFooter } from './StepFooter';
import type { ClaimTypeInfo, DraftClaim } from './types';

/** Draws step 1. */
export function StepType({ claim, onNext }: { claim: DraftClaim; onNext: () => void }) {
  const types = useApiData<{ claimTypes: ClaimTypeInfo[] }>('/claim-types');
  const info = types.data?.claimTypes.find((type) => type.code === claim.claimType.code);

  return (
    <div>
      <div className="flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">
          <Icon name={claimTypeIcon(claim.claimType.icon)} size={30} weight="duotone" />
        </span>
        <div>
          <h2 className="text-h3">{claim.claimType.name}</h2>
          {info?.description ? <p className="mt-1 text-ink/70">{info.description}</p> : null}
        </div>
      </div>

      {info ? (
        <div className="mt-6">
          <h3 className="mb-2 text-base font-semibold">Documents worth having ready</h3>
          <DocumentChecklist documents={info.requiredDocuments} />
        </div>
      ) : null}

      <p className="mt-6 rounded-card bg-ink/5 p-4 text-sm text-ink/80">
        The type of claim cannot be changed once chosen, because the questions and documents depend
        on it. If you picked the wrong one, delete this draft and start again.
      </p>

      <StepFooter onNext={onNext} nextLabel="Continue" />
    </div>
  );
}
