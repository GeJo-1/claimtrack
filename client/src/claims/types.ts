/**
 * ============================================================
 * FILE: client/src/claims/types.ts
 * PURPOSE: The shapes of the claim data the wizard receives from the server.
 * USED BY: every file in client/src/claims and the wizard pages.
 * HOW IT WORKS (plain English): plain descriptions of what the server sends. Dates arrive as
 *   text. Money arrives as text such as "4500.00" (the database keeps exact decimals). Any
 *   answer not given yet is null.
 * RELATED REQUIREMENT: Section 5.3 (claim wizard)
 * ============================================================
 */

import type { ClaimStatus, ClaimTypeCode } from '@claimtrack/shared';

export type RequiredDocumentInfo = { id: string; name: string; isRequired: boolean };

/** One entry of the public claim-types list. */
export type ClaimTypeInfo = {
  code: string;
  name: string;
  description: string | null;
  icon: string | null;
  requiredDocuments: RequiredDocumentInfo[];
};

/** A claim as the wizard sees it (the "one claim" answer of the server). */
export type DraftClaim = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  wizardStep: number;
  policyNumber: string | null;
  incidentDate: string | null;
  incidentLocation: string | null;
  incidentDescription: string | null;
  vehicleRegistration: string | null;
  estimatedLossGhs: string | null;
  submittedAt?: string | null;
  claimType: { code: string; name: string; icon: string | null };
};

/** A claim as it appears in the list of the customer's claims. */
export type ClaimListItem = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  wizardStep: number;
  createdAt: string;
  submittedAt?: string | null;
  statusChangedAt?: string;
  claimType?: { code: string; name: string; icon: string | null };
};

/** What every wizard step receives. */
export interface StepProps {
  claim: DraftClaim;
  /** Tells the wizard what was just saved, so it can move its progress forward. */
  onSaved: (changes: Partial<DraftClaim>) => void;
  onBack: () => void;
  onNext: () => void;
}

/** The details step also needs the claim type's code, to know whether a vehicle is required. */
export interface DetailsStepProps extends StepProps {
  typeCode: ClaimTypeCode;
}

/** One uploaded document, as the document list shows it (the stored file name is never sent). */
export type ClaimDocumentInfo = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  requiredDocumentId: string | null;
  /** The request for information this file was sent for (absent or null for ordinary files). */
  informationRequestId?: string | null;
  createdAt: string;
};

export type ClaimEventKind =
  | 'CREATED'
  | 'SUBMITTED'
  | 'STATUS_CHANGED'
  | 'ASSIGNED'
  | 'INFO_REQUESTED'
  | 'INFO_RESPONDED'
  | 'DOCUMENT_ADDED'
  | 'RECOMMENDATION_RECORDED'
  | 'DECISION_MADE'
  | 'NOTE_ADDED';

/** One line of a claim's timeline (the server sends only the ones meant for the customer). */
export type ClaimEventInfo = {
  type: ClaimEventKind;
  message: string;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  createdAt: string;
};

/** An officer's request for more information that the customer has not answered yet. */
export type OpenInformationRequest = {
  id: string;
  message: string;
  requestedItems: string[];
  replyByDate: string | null;
  createdAt: string;
};

/** A submitted claim as the claim page sees it. */
export type ClaimDetail = DraftClaim & {
  createdAt: string;
  statusChangedAt: string;
  events: ClaimEventInfo[];
  /** The request waiting for an answer (the server sends at most one). */
  informationRequests: OpenInformationRequest[];
};
