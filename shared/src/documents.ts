/**
 * ============================================================
 * FILE: shared/src/documents.ts
 * PURPOSE: The rules for uploaded documents: which types, how big, how many.
 * USED BY: the server (to enforce them) and later the website (to show them and warn early).
 * HOW IT WORKS (plain English): one list of the accepted file kinds, each with its real
 *   type name and the file-name endings that are allowed for it, plus the size and count limits.
 *   The server always re-checks; the website only uses this to be helpful.
 * RELATED REQUIREMENT: Section 5.3 (document upload); Section 5.1 (secure file handling)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Limits
// ------------------------------------------------------------
/** The largest file we accept: 5 megabytes. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** The most documents one claim may hold. */
export const MAX_DOCUMENTS_PER_CLAIM = 15;

// ------------------------------------------------------------
// SECTION 2: The accepted kinds
// ------------------------------------------------------------
export const DOCUMENT_KINDS = {
  pdf: { mime: 'application/pdf', label: 'PDF', extensions: ['pdf'] },
  jpeg: { mime: 'image/jpeg', label: 'JPEG photo', extensions: ['jpg', 'jpeg'] },
  png: { mime: 'image/png', label: 'PNG image', extensions: ['png'] },
} as const;

export type DocumentKind = keyof typeof DOCUMENT_KINDS;

/** For the website's file picker: the endings it should offer. */
export const DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';

// ------------------------------------------------------------
// SECTION 3: Small helper
// ------------------------------------------------------------
/** Takes a file name; returns its ending in lower case, without the dot ("Scan.PDF" gives "pdf"). */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}
