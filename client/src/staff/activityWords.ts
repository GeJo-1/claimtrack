/**
 * ============================================================
 * FILE: client/src/staff/activityWords.ts
 * PURPOSE: Turns audit codes and audit detail text into plain words for the "My activity" page.
 * USED BY: client/src/pages/StaffActivityPage.tsx
 * HOW IT WORKS (plain English): 1) a short list gives friendly names to the actions staff do most
 *   2) any other code is made readable by lower-casing it and swapping underscores for spaces
 *   3) the audit detail ends with a technical request number in brackets; that is removed so
 *   people read a sentence, not a log line.
 * RELATED REQUIREMENT: Section 5.3 (my activity); Goal 2 (plain language)
 * ============================================================
 */

const ACTION_WORDS: Record<string, string> = {
  CLAIM_ASSIGNED: 'Claim assigned',
  STATUS_CHANGED: 'Status changed',
  NOTE_ADDED: 'Note added',
  INFO_REQUESTED: 'Information requested',
  DECISION_RECOMMENDED: 'Decision recommended',
  DECISION_CONFIRMED: 'Decision answered',
  PERMISSION_DENIED: 'Action refused',
};

/** A friendly name for an audit action. The viewer and the downloader share one code, so the detail decides. */
export function actionWords(action: string, detail: string | null): string {
  if (action === 'DOCUMENT_DOWNLOADED')
    return detail?.startsWith('Viewed') ? 'Document opened' : 'Document downloaded';
  const known = ACTION_WORDS[action];
  if (known) return known;
  const plain = action.toLowerCase().replaceAll('_', ' ');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** The audit detail without its trailing "(request ...)" part. */
export function cleanDetail(detail: string | null): string {
  if (!detail) return '';
  return detail.replace(/\s*\(request [^)]*\)\s*$/, '').trim();
}
