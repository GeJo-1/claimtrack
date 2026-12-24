/**
 * ============================================================
 * FILE: client/src/staff/types.ts
 * PURPOSE: The shapes of the data the staff screens receive from the server.
 * USED BY: the staff queue, the work dashboard and the claim workspace.
 * HOW IT WORKS (plain English): plain descriptions of what /api/staff sends. Dates arrive as text,
 *   money as text such as "4500.00", and anything not set yet is null.
 * RELATED REQUIREMENT: Section 5.3 (staff queue and workspace)
 * ============================================================
 */

import type {
  ClaimStatus,
  DecisionRecommendation,
  DecisionResolution,
  Role,
  StaffActions,
  StaffQueueQuery,
} from '@claimtrack/shared';
import type { ClaimEventKind } from '@/claims/types';

export type ClaimPriority = NonNullable<StaffQueueQuery['priority']>;

/**
 * The NIC deadline clock of one claim, worked out by the server (null: no deadline is running).
 * "daysLeft" counts only the days that count under the rules; 0 means due today; negative means overdue.
 */
export type SlaClock = {
  stage: 'DISCHARGE_VOUCHER' | 'PAYMENT';
  stageLabel: string;
  startedOn: string;
  dueOn: string;
  daysLeft: number;
  totalDays: number;
  dayType: 'working' | 'calendar';
  level: 'GREEN' | 'AMBER' | 'RED' | 'OVERDUE';
};

/** One row of the staff work queue. */
export type QueueClaim = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  priority: ClaimPriority;
  submittedAt: string | null;
  statusChangedAt: string;
  /** Whole days since submission (calculated by the server). */
  ageDays: number | null;
  estimatedLossGhs: string | null;
  claimType: { code: string; name: string; icon: string | null };
  customer: { firstName: string; lastName: string };
  assignedOfficer: { id: string; firstName: string; lastName: string } | null;
  /** The NIC deadline clock; missing or null when no deadline is running. */
  sla?: SlaClock | null;
};

/** Counts for the queue's tabs. They ignore the filters, so the numbers stay steady. */
export type QueueTotals = {
  all: number;
  unassigned: number;
  mine: number;
  byStatus: Partial<Record<ClaimStatus, number>>;
};

export type QueueResponse = {
  claims: QueueClaim[];
  total: number;
  page: number;
  pageSize: number;
  totals: QueueTotals;
};

/** An officer or supervisor who can be given a claim. */
export type OfficerInfo = {
  id: string;
  firstName: string;
  lastName: string;
  role: 'CLAIMS_OFFICER' | 'SUPERVISOR';
  openClaims: number;
};

// ------------------------------------------------------------
// The claim workspace (GET /api/staff/claims/:id)
// ------------------------------------------------------------

/** A person's name as the server sends it. */
export type PersonName = { firstName: string; lastName: string };

/** A person's name and role (who did something). */
export type PersonWithRole = PersonName & { role: Role };

/** One line of the document checklist for the claim's type. */
export type ChecklistItem = {
  id: string;
  name: string;
  description: string | null;
  isRequired: boolean;
  /** How many files the customer has attached to this line. */
  fileCount: number;
};

export type WorkspaceDocument = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  /** The checklist line this file was attached to, if any. */
  requiredDocumentId: string | null;
  /** Set when the file was sent in reply to an information request. */
  informationRequestId: string | null;
  uploadedBy: PersonWithRole;
};

export type WorkspaceEvent = {
  id: string;
  type: ClaimEventKind;
  message: string;
  /** False for internal events (staff notes, assignments) that the customer never sees. */
  visibleToCustomer: boolean;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  createdAt: string;
  actor: PersonWithRole | null;
};

export type InformationRequestState = 'OPEN' | 'RESPONDED' | 'CANCELLED';

export type WorkspaceInfoRequest = {
  id: string;
  message: string;
  requestedItems: string[];
  /** A date, or null when no reply-by date was set. */
  replyByDate: string | null;
  status: InformationRequestState;
  response: string | null;
  respondedAt: string | null;
  createdAt: string;
  requestedBy: PersonName;
};

export type WorkspaceNote = {
  id: string;
  body: string;
  createdAt: string;
  author: PersonName & { id: string };
};

export type WorkspaceDecision = {
  id: string;
  recommendation: DecisionRecommendation;
  recommendationReason: string;
  recommendedAt: string;
  recommendedBy: PersonName;
  /** Null while the supervisor has not answered yet. */
  resolution: DecisionResolution | null;
  resolutionReason: string | null;
  customerFacingReason: string | null;
  resolvedAt: string | null;
  resolvedBy: PersonName | null;
};

export type WorkspaceAuditEntry = {
  id: number;
  createdAt: string;
  action: string;
  actorLabel: string;
  actorRole: string | null;
  detail: string | null;
};

/** Everything the workspace screen shows about one claim. */
export type WorkspaceClaim = {
  id: string;
  reference: string | null;
  status: ClaimStatus;
  priority: ClaimPriority;
  policyNumber: string | null;
  incidentDate: string | null;
  incidentLocation: string | null;
  incidentDescription: string | null;
  vehicleRegistration: string | null;
  estimatedLossGhs: string | null;
  createdAt: string;
  submittedAt: string | null;
  statusChangedAt: string;
  liabilityAdmittedAt: string | null;
  dischargeVoucherSignedAt: string | null;
  settlementRecordedAt: string | null;
  closedAt: string | null;
  claimType: { code: string; name: string; icon: string | null };
  checklist: {
    items: ChecklistItem[];
    completeness: { required: number; received: number; percent: number };
  };
  actions: StaffActions;
  canViewAudit: boolean;
  auditHistory: WorkspaceAuditEntry[];
  /** The NIC deadline clock; missing or null when no deadline is running. */
  sla?: SlaClock | null;
  customer: PersonName & { id: string; email: string; phone: string | null };
  assignedOfficer: (PersonName & { id: string }) | null;
  documents: WorkspaceDocument[];
  events: WorkspaceEvent[];
  informationRequests: WorkspaceInfoRequest[];
  internalNotes: WorkspaceNote[];
  decisions: WorkspaceDecision[];
};

// ------------------------------------------------------------
// Supervisor pages (decision approvals)
// ------------------------------------------------------------

/** One recommendation that is waiting for a supervisor's final answer. */
export type ApprovalItem = {
  /** The decision's own id. */
  id: string;
  recommendation: 'APPROVE' | 'DECLINE';
  recommendationReason: string;
  recommendedAt: string;
  /** Whole days since the recommendation was made (calculated by the server). */
  waitingDays: number;
  recommendedBy: { firstName: string; lastName: string };
  claim: {
    id: string;
    reference: string | null;
    priority: ClaimPriority;
    estimatedLossGhs: string | null;
    claimType: { code: string; name: string; icon: string | null };
    customer: { firstName: string; lastName: string };
    assignedOfficer: { id: string; firstName: string; lastName: string } | null;
  };
};

export type ApprovalsResponse = {
  approvals: ApprovalItem[];
  /** All waiting recommendations, which can be more than the list shows (the server caps it at 100). */
  total: number;
};

// ------------------------------------------------------------
// My activity (a person's own recent actions)
// ------------------------------------------------------------

/** One thing the signed-in person did, taken from the audit log. */
export type ActivityEntry = {
  id: number;
  createdAt: string;
  /** The audit action code, such as "NOTE_ADDED". */
  action: string;
  claimId: string | null;
  claimReference: string | null;
  detail: string | null;
};

export type ActivityResponse = {
  activity: ActivityEntry[];
  /** How many of each action the person did in the last 7 days. */
  lastSevenDays: Record<string, number>;
};
