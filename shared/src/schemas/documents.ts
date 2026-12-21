/**
 * ============================================================
 * FILE: shared/src/schemas/documents.ts
 * PURPOSE: Checks the small pieces of an upload request: the web address and the form fields.
 * USED BY: server/src/routes/documents.ts
 * HOW IT WORKS (plain English): ids must look like real ids. Two optional fields may travel with
 *   the file: the checklist item it is for, and (when the officer has asked for more
 *   information) the request it answers. (The file itself is checked separately, by looking inside it.)
 * RELATED REQUIREMENT: Section 5.3 (document upload); Section 5.1 (validate every input)
 * ============================================================
 */

import { z } from 'zod';

/** The :id and :documentId parts of a document web address. */
export const claimDocumentParamsSchema = z.object({
  id: z.string().uuid('That claim reference is not valid.'),
  documentId: z.string().uuid('That document reference is not valid.'),
});

/** The text fields sent along with the file. */
export const uploadFieldsSchema = z.object({
  requiredDocumentId: z.string().uuid('That checklist item is not valid.').optional(),
  informationRequestId: z.string().uuid('That request for information is not valid.').optional(),
});
