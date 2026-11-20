/**
 * ============================================================
 * FILE: client/src/claims/DocumentChecklist.tsx
 * PURPOSE: Lists the documents that go with a type of claim, marked Required or Optional.
 * USED BY: the start page and the "claim type" step; the upload step reuses the same data.
 * HOW IT WORKING (plain English): takes the list the server sends for the claim type and
 *   draws one line per document. The word "Required" or "Optional" is written out, never
 *   shown by colour alone.
 * RELATED REQUIREMENT: Section 5.3 (document checklist per claim type)
 * ============================================================
 */

import { Icon } from '@/components/Icon';
import { cn } from '@/lib/cn';
import type { RequiredDocumentInfo } from './types';

/** Draws the checklist. */
export function DocumentChecklist({ documents }: { documents: RequiredDocumentInfo[] }) {
  if (documents.length === 0) {
    return (
      <p className="text-ink/70">
        No documents are listed for this type, but you can add supporting files.
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {documents.map((document) => (
        <li key={document.id} className="flex items-start gap-2">
          <Icon name="document" size={20} weight="duotone" className="mt-0.5 shrink-0 text-brand" />
          <span>
            {document.name}
            <span
              className={cn(
                'ml-2 rounded-full px-2 py-0.5 text-xs font-semibold',
                document.isRequired ? 'bg-accent-500/20 text-ink' : 'bg-ink/10 text-ink/70',
              )}
            >
              {document.isRequired ? 'Required' : 'Optional'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
