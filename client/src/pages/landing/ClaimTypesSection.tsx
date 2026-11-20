/**
 * ============================================================
 * FILE: client/src/pages/landing/ClaimTypesSection.tsx
 * PURPOSE: Shows the kinds of claim you can make and the documents each one needs.
 * USED BY: client/src/pages/LandingPage.tsx
 * HOW IT WORKS (plain English): asks the server's public claim-types list (so this section can
 *   never disagree with the real system), shows placeholder blocks while loading, and a clear
 *   message with a retry button if it fails. Each card opens to the list of documents to prepare.
 * RELATED REQUIREMENT: Section 5.3 (claim types, document checklist)
 * ============================================================
 */

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { claimTypeIcon } from '@/lib/claimTypeIcon';
import { useApiData } from '@/lib/useApiData';

type ClaimTypeInfo = {
  code: string;
  name: string;
  description: string | null;
  icon: string | null;
  requiredDocuments: { id: string; name: string; isRequired: boolean }[];
};

/** Draws the claim-types grid. */
export function ClaimTypesSection() {
  const types = useApiData<{ claimTypes: ClaimTypeInfo[] }>('/claim-types');

  if (types.loading) {
    return (
      <div
        role="status"
        aria-label="Loading claim types"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-40 rounded-card" />
        ))}
      </div>
    );
  }

  if (types.error || !types.data) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-card border border-danger/40 bg-danger/10 p-4 text-danger"
      >
        <Icon name="warning" weight="duotone" />
        <span className="font-medium">We could not load the claim types.</span>
        <Button variant="secondary" onClick={types.reload}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {types.data.claimTypes.map((type) => (
        <li key={type.code} className="rounded-card border border-line bg-card p-5 shadow-rest">
          <Icon name={claimTypeIcon(type.icon)} size={32} weight="duotone" className="text-brand" />
          <h3 className="mt-3">{type.name}</h3>
          {type.description ? <p className="mt-1 text-ink/70">{type.description}</p> : null}
          <details className="mt-3">
            <summary className="cursor-pointer font-semibold text-brand">
              Documents to prepare ({type.requiredDocuments.length})
            </summary>
            <ul className="mt-2 grid gap-1 text-sm">
              {type.requiredDocuments.map((document) => (
                <li key={document.id} className="flex items-start gap-2">
                  <Icon name="document" size={18} className="mt-0.5 shrink-0 text-ink/60" />
                  <span>
                    {document.name}
                    {document.isRequired ? null : <span className="text-ink/70"> (optional)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
