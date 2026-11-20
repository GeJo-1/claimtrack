/**
 * ============================================================
 * FILE: server/src/documents/fileType.ts
 * PURPOSE: Finds out what an uploaded file REALLY is by looking at its first bytes.
 * USED BY: server/src/documents/uploadDocument.ts
 * HOW IT WORKS (plain English): every PDF starts with "%PDF-", every JPEG with FF D8 FF and
 *   every PNG with an 8-byte signature. We compare the file's opening bytes to those
 *   signatures. We never trust the file name or what the browser says, because both are
 *   written by the sender and can lie ("virus.exe" renamed "photo.jpg").
 * RELATED REQUIREMENT: Section 5.1 (secure upload: magic-byte checks)
 * ============================================================
 */

import { DOCUMENT_KINDS, extensionOf, type DocumentKind } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: The signatures
// ------------------------------------------------------------
const startsWith = (buffer: Buffer, bytes: number[]): boolean =>
  buffer.length >= bytes.length && bytes.every((byte, index) => buffer[index] === byte);

/** Takes the file's bytes; returns its real kind, or null if it is none of the accepted kinds. */
export function detectDocumentKind(buffer: Buffer): DocumentKind | null {
  if (startsWith(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  return null;
}

// ------------------------------------------------------------
// SECTION 2: Does the name agree with the contents?
// ------------------------------------------------------------
/** True if the file name ends the way this kind of file should ("scan.pdf" for a PDF). */
export function nameMatchesKind(fileName: string, kind: DocumentKind): boolean {
  return (DOCUMENT_KINDS[kind].extensions as readonly string[]).includes(extensionOf(fileName));
}

/** The ending we give the stored copy ("pdf", "jpg" or "png"). */
export function storedExtension(kind: DocumentKind): string {
  return DOCUMENT_KINDS[kind].extensions[0];
}

// ------------------------------------------------------------
// SECTION 3: Making the label safe
// ------------------------------------------------------------
/**
 * Takes the name the sender gave; returns a tidy label for screens and audit entries:
 * no folder parts, no hidden control characters, at most 120 characters.
 * (The label is never used as a real file name on disk.)
 */
export function cleanFileName(raw: string): string {
  const lastPart = raw.replace(/\\/g, '/').split('/').pop() ?? '';
  const visible = [...lastPart]
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127;
    })
    .join('');
  return visible.trim().slice(0, 120) || 'document';
}
