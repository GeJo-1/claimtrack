/**
 * ============================================================
 * FILE: prisma/seed/claimBuilder.ts
 * PURPOSE: Turns ONE row of the claim plan into a complete synthetic claim with its
 *          whole history: timeline events, audit entries, notes, information
 *          requests, decisions, notifications and simulated emails.
 * USED BY: prisma/seed/claims.ts.
 * HOW IT WORKS (plain English): 1) works out the path the claim took (for example
 *   Submitted → Under review → Assessment) 2) spreads the claim's age across those
 *   stages 3) at each step writes what the customer would see, what the audit
 *   trail would record, and any request or decision involved 4) checks every
 *   step against the real status rules and stops if one is illegal.
 * RELATED REQUIREMENT: Section 10: synthetic seed data; Section 5.4 audit entries
 * ============================================================
 */

import { randomUUID } from 'node:crypto';
import { TRANSITIONS, type AuditAction, type ClaimStatus, type Role } from '@claimtrack/shared';
import type { Prisma } from '../../server/src/generated/prisma/client';
import {
  CUSTOMER_DECLINE_REASONS,
  CUSTOMER_RESPONSES,
  INFO_REQUESTS,
  LOCATIONS,
  NOTE_TEXTS,
  PLATE_PREFIXES,
  RECOMMEND_APPROVE_REASONS,
  RECOMMEND_DECLINE_REASONS,
  SENT_BACK_REASONS,
  SUPERVISOR_CONFIRM_REASONS,
  SUPERVISOR_OVERRIDE_REASON,
  TYPE_PROFILES,
} from './claimData';
import type { PlanOptions, PlanRow } from './claimPlan';
import { createRng, type Rng } from './random';
import { makeSyntheticFile, type SeedFile } from './syntheticFiles';

// ------------------------------------------------------------
// SECTION 1: Constants and types
// ------------------------------------------------------------
const DAY = 86_400_000;
const MINUTE = 60_000;

export type Person = { id: string; email: string; first: string; last: string; role: Role };
export type AuditRow = Prisma.AuditLogCreateManyInput & { createdAt: Date };

export type BuildContext = {
  now: number;
  rng: Rng;
  typeIdByCode: Map<string, string>;
  customers: Person[];
  officers: Person[];
  supervisors: Person[];
  /** Planned reference numbers, by plan row index. */
  references: Map<number, string>;
  /** Each claim type's checklist (in order), by type code. */
  requiredDocs: Map<string, { id: string; name: string; isRequired: boolean }[]>;
  /** Claims already built (so a duplicate can copy an earlier one). */
  built: BuiltClaim[];
};

export type BuiltClaim = {
  claim: Prisma.ClaimUncheckedCreateInput;
  audit: AuditRow[];
  outbox: Prisma.OutboxMessageCreateManyInput[];
  customer: Person;
  policyNumber: string | null;
  vehicle: string | null;
  incidentDate: Date | null;
  documents: Prisma.ClaimDocumentCreateManyInput[];
  /** The real files behind the documents; claims.ts writes them to private storage. */
  files: SeedFile[];
};

type EventType =
  | 'CREATED'
  | 'SUBMITTED'
  | 'STATUS_CHANGED'
  | 'ASSIGNED'
  | 'INFO_REQUESTED'
  | 'INFO_RESPONDED'
  | 'RECOMMENDATION_RECORDED'
  | 'DECISION_MADE'
  | 'NOTE_ADDED'
  | 'DOCUMENT_ADDED';

type EventDraft = {
  type: EventType;
  message: string;
  visible: boolean;
  from?: ClaimStatus;
  to?: ClaimStatus;
  actor?: Person;
  atMs: number;
};

type AuditExtra = {
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  detail?: string;
};

// ------------------------------------------------------------
// SECTION 2: Small helpers
// ------------------------------------------------------------

/** Returns midnight (UTC) of the day containing the given time. */
function startOfUtcDay(ms: number): Date {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Returns an invented Ghana-style number plate, such as "GR 4821-24". */
function plateNumber(rng: Rng): string {
  return `${rng.pick(PLATE_PREFIXES)} ${rng.int(100, 9999)}-${rng.int(21, 26)}`;
}

/** Picks an officer: uneven on purpose so the workload chart is interesting. */
function pickOfficer(ctx: BuildContext, preferred?: number): Person {
  if (preferred !== undefined) {
    const chosen = ctx.officers[preferred];
    if (chosen) return chosen;
  }
  const weights = [4, 3, 2, 1];
  const total = ctx.officers.reduce((sum, _officer, i) => sum + (weights[i] ?? 1), 0);
  let roll = ctx.rng.next() * total;
  for (const [i, officer] of ctx.officers.entries()) {
    roll -= weights[i] ?? 1;
    if (roll <= 0) return officer;
  }
  return ctx.rng.pick(ctx.officers);
}

// ------------------------------------------------------------
// SECTION 3: The path a claim took
// What it does: the list of statuses from SUBMITTED to the final status.
// Why: every step is checked against the shared state machine later.
// ------------------------------------------------------------
function buildPath(final: ClaimStatus, opts: PlanOptions): ClaimStatus[] {
  const reviewed: ClaimStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'ASSESSMENT', 'DECISION_PENDING'];
  switch (final) {
    case 'DRAFT':
      return [];
    case 'SUBMITTED':
      return ['SUBMITTED'];
    case 'UNDER_REVIEW':
      return ['SUBMITTED', 'UNDER_REVIEW'];
    case 'INFORMATION_REQUESTED':
      return ['SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUESTED'];
    case 'ASSESSMENT':
      if (opts.infoLoop)
        return ['SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUESTED', 'UNDER_REVIEW', 'ASSESSMENT'];
      if (opts.sentBack) return [...reviewed, 'ASSESSMENT'];
      return ['SUBMITTED', 'UNDER_REVIEW', 'ASSESSMENT'];
    case 'DECISION_PENDING':
      return reviewed;
    case 'APPROVED':
      return [...reviewed, 'APPROVED'];
    case 'DECLINED':
      return [...reviewed, 'DECLINED'];
    case 'SETTLEMENT_RECORDED':
      return [...reviewed, 'APPROVED', 'SETTLEMENT_RECORDED'];
    case 'CLOSED':
      return [...reviewed, 'APPROVED', 'SETTLEMENT_RECORDED', 'CLOSED'];
  }
}

// ------------------------------------------------------------
// SECTION 4: Spreading time across the stages
// What it does: splits the claim's age into a duration for each earlier stage.
// Why: longer stages (assessment) get more time, with a little randomness.
//      Stages with a "fixed" duration (the approved stage before settlement) keep theirs.
// ------------------------------------------------------------
const STAGE_WEIGHT: Partial<Record<ClaimStatus, number>> = {
  SUBMITTED: 1,
  UNDER_REVIEW: 2,
  INFORMATION_REQUESTED: 3,
  ASSESSMENT: 4,
  DECISION_PENDING: 1.2,
  APPROVED: 2,
  SETTLEMENT_RECORDED: 1,
};

/** Returns the duration in days of every stage except the last (current) one. */
function stageDurations(
  path: ClaimStatus[],
  totalDays: number,
  fixed: Map<number, number>,
  rng: Rng,
  rowNumber: number,
): number[] {
  const count = path.length - 1;
  if (count <= 0) {
    if (Math.abs(totalDays) > 1e-6) {
      throw new Error(
        `Plan row ${rowNumber}: ageDays and inCurrentDays must match for a claim in its first stage`,
      );
    }
    return [];
  }

  const fixedTotal = [...fixed.values()].reduce((sum, days) => sum + days, 0);
  const free: number[] = [];
  for (let i = 0; i < count; i++) if (!fixed.has(i)) free.push(i);

  const remaining = totalDays - fixedTotal;
  if (remaining < free.length * 0.05) {
    throw new Error(
      `Plan row ${rowNumber}: not enough time between ageDays and inCurrentDays for every stage`,
    );
  }
  const weights = free.map(
    (i) => (STAGE_WEIGHT[path[i] ?? 'SUBMITTED'] ?? 1) * (0.75 + rng.next() * 0.5),
  );
  const weightSum = weights.reduce((sum, w) => sum + w, 0);

  const durations: number[] = [];
  for (let i = 0; i < count; i++) {
    const fixedDays = fixed.get(i);
    if (fixedDays !== undefined) {
      durations.push(fixedDays);
    } else {
      durations.push(remaining * ((weights[free.indexOf(i)] ?? 1) / weightSum));
    }
  }
  return durations;
}

// ------------------------------------------------------------
// SECTION 5: Build one claim
// ------------------------------------------------------------

/** Takes a plan row, its index and the shared context; returns the claim and its history. */
export function buildClaim(row: PlanRow, index: number, ctx: BuildContext): BuiltClaim {
  const { rng, now } = ctx;
  const opts = row.options ?? {};
  const rowNumber = index + 1;
  const isDraft = row.status === 'DRAFT';

  const profile = TYPE_PROFILES[row.type];
  const claimTypeId = ctx.typeIdByCode.get(row.type);
  if (!profile || !claimTypeId)
    throw new Error(`Plan row ${rowNumber}: unknown claim type ${row.type}`);

  const id = randomUUID();
  const reference = ctx.references.get(index) ?? null;
  if (!isDraft && !reference) throw new Error(`Plan row ${rowNumber}: no reference number planned`);

  // ---- People and basic details ----
  const original = opts.dupOf !== undefined ? ctx.built[opts.dupOf] : undefined;
  if (opts.dupOf !== undefined && !original)
    throw new Error(`Plan row ${rowNumber}: dupOf points to a later row`);

  const customer =
    original?.customer ??
    (opts.customer
      ? ctx.customers.find((person) => person.email === opts.customer)
      : rng.pick(ctx.customers));
  if (!customer) throw new Error(`Plan row ${rowNumber}: customer ${opts.customer} not found`);

  const policyNumber = original?.policyNumber ?? `${profile.policyPrefix}-${rng.int(10000, 99999)}`;
  const vehicle = profile.hasVehicle ? (original?.vehicle ?? plateNumber(rng)) : null;
  const priority = opts.priority ?? (rng.chance(0.1) ? 'HIGH' : rng.chance(0.2) ? 'LOW' : 'NORMAL');

  // ---- Path and timing ----
  const path = buildPath(row.status, opts);
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    if (!from || !to || !TRANSITIONS[from].some((move) => move.to === to)) {
      throw new Error(`Plan row ${rowNumber}: ${from} → ${to} is not a legal status change`);
    }
  }
  const idxApproved = path.indexOf('APPROVED');
  const idxSettled = path.indexOf('SETTLEMENT_RECORDED');
  const idxClosed = path.indexOf('CLOSED');

  const fixed = new Map<number, number>();
  let voucherDelayDays = 0;
  if (idxApproved >= 0 && idxSettled >= 0) {
    voucherDelayDays = rng.float(1, 3);
    const paymentDelayDays = opts.lateSettlement ? rng.float(7, 9) : rng.float(1, 4);
    fixed.set(idxApproved, voucherDelayDays + paymentDelayDays);
  }
  if (idxClosed >= 0) fixed.set(idxSettled, rng.float(1, 3));

  const submittedAtMs = now - row.ageDays * DAY;
  const times: number[] = [];
  if (path.length > 0) {
    times.push(submittedAtMs);
    for (const days of stageDurations(
      path,
      row.ageDays - row.inCurrentDays,
      fixed,
      rng,
      rowNumber,
    )) {
      times.push((times[times.length - 1] ?? submittedAtMs) + days * DAY);
    }
  }
  const timeAt = (i: number): number => {
    const value = times[i];
    if (value === undefined) throw new Error(`Plan row ${rowNumber}: missing time for step ${i}`);
    return value;
  };

  const createdAtMs = isDraft ? now - row.ageDays * DAY : submittedAtMs - rng.float(0.1, 2) * DAY;
  const enteredCurrentMs = isDraft ? createdAtMs : timeAt(path.length - 1);

  // ---- People who work on it ----
  const officer = path.length > 1 ? pickOfficer(ctx, opts.officer) : undefined;
  const supervisor = rng.pick(ctx.supervisors);
  const staff = (): Person => {
    if (!officer) throw new Error(`Plan row ${rowNumber}: no officer assigned`);
    return officer;
  };

  // ---- Accumulators ----
  const events: EventDraft[] = [];
  const audit: AuditRow[] = [];
  const infoRequests: Prisma.InformationRequestUncheckedCreateWithoutClaimInput[] = [];
  const decisions: Prisma.DecisionUncheckedCreateWithoutClaimInput[] = [];
  let openRequest: Prisma.InformationRequestUncheckedCreateWithoutClaimInput | undefined;
  let decision: Prisma.DecisionUncheckedCreateWithoutClaimInput | undefined;

  const documents: Prisma.ClaimDocumentCreateManyInput[] = [];
  const files: SeedFile[] = [];
  const addEvent = (event: EventDraft): void => void events.push(event);
  const addAudit = (
    action: AuditAction,
    actor: Person | null,
    atMs: number,
    extra: AuditExtra = {},
  ): void => {
    audit.push({
      createdAt: new Date(atMs),
      action,
      actorId: actor?.id ?? null,
      actorRole: actor?.role ?? null,
      actorLabel: actor ? `${actor.first} ${actor.last}` : null,
      claimId: id,
      claimReference: reference,
      entityType: 'Claim',
      entityId: id,
      beforeValue: extra.before,
      afterValue: extra.after,
      detail: extra.detail,
    });
  };

  // ---- Documents: what the checklist asks for, and the helper that "uploads" one ----
  // A separate random generator, so adding documents never changes the rest of the demo data.
  const docRng = createRng(7000 + index);
  const checklist = ctx.requiredDocs.get(row.type) ?? [];
  const requiredItems = checklist.filter((item) => item.isRequired);
  const optionalItems = checklist.filter((item) => !item.isRequired);
  const wentThroughRequest = path.includes('INFORMATION_REQUESTED');
  // The claim that was asked for more information was missing one document at first.
  const missingAtFirst = wentThroughRequest ? requiredItems[requiredItems.length - 1] : undefined;
  // A few brand-new submitted claims also lack one document (documents are optional at submission).
  const stillMissing =
    !wentThroughRequest &&
    row.status === 'SUBMITTED' &&
    requiredItems.length > 1 &&
    docRng.chance(0.4)
      ? requiredItems[requiredItems.length - 1]
      : undefined;

  const addDocument = (
    item: { id: string; name: string } | undefined,
    atMs: number,
    informationRequestId?: string,
  ): void => {
    const file = makeSyntheticFile({
      title: item?.name ?? 'Supporting photo',
      claimLabel: reference ?? `DRAFT-${rowNumber}`,
      sequence: documents.length + 1,
    });
    const documentId = randomUUID();
    files.push({ storedName: file.storedName, buffer: file.buffer });
    documents.push({
      id: documentId,
      claimId: id,
      requiredDocumentId: item?.id ?? null,
      informationRequestId: informationRequestId ?? null,
      uploadedById: customer.id,
      originalName: file.originalName,
      storedName: file.storedName,
      mimeType: file.mimeType,
      sizeBytes: file.buffer.length,
      checksumSha256: file.checksumSha256,
      createdAt: new Date(atMs),
    });
    addEvent({
      type: 'DOCUMENT_ADDED',
      message: `You added a document: ${file.originalName}`,
      visible: true,
      actor: customer,
      atMs,
    });
    audit.push({
      createdAt: new Date(atMs),
      action: 'DOCUMENT_UPLOADED',
      actorId: customer.id,
      actorRole: customer.role,
      actorLabel: `${customer.first} ${customer.last}`,
      claimId: id,
      claimReference: reference,
      entityType: 'ClaimDocument',
      entityId: documentId,
      detail: `Uploaded "${file.originalName}" (${file.mimeType}, ${file.buffer.length} bytes, sha256 ${file.checksumSha256.slice(0, 12)}…)`,
    });
  };

  // ---- Creation and submission ----
  addEvent({
    type: 'CREATED',
    message: 'You started a new claim.',
    visible: true,
    actor: customer,
    atMs: createdAtMs,
  });
  addAudit('CLAIM_CREATED', customer, createdAtMs, { detail: 'Draft claim started' });
  if (!isDraft) {
    addEvent({
      type: 'SUBMITTED',
      message: `We’ve received your claim. Your reference is ${reference}.`,
      visible: true,
      from: 'DRAFT',
      to: 'SUBMITTED',
      actor: customer,
      atMs: submittedAtMs,
    });
    addAudit('CLAIM_SUBMITTED', customer, submittedAtMs, {
      before: { status: 'DRAFT' },
      after: { status: 'SUBMITTED' },
    });
  }

  // ---- Every later step ----
  const willDecline = path.includes('DECLINED');
  const willApprove = path.includes('APPROVED');
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1] as ClaimStatus;
    const to = path[i] as ClaimStatus;
    const t = timeAt(i);
    const change = { before: { status: from }, after: { status: to } };

    switch (to) {
      case 'UNDER_REVIEW': {
        if (from === 'SUBMITTED') {
          const assigner = rng.chance(0.5) ? supervisor : staff();
          addEvent({
            type: 'ASSIGNED',
            message: `Your claim has been assigned to ${staff().first}.`,
            visible: true,
            actor: assigner,
            atMs: t - 2 * MINUTE,
          });
          addAudit('CLAIM_ASSIGNED', assigner, t - 2 * MINUTE, {
            after: { assignedOfficer: `${staff().first} ${staff().last}` },
          });
          addEvent({
            type: 'STATUS_CHANGED',
            message: 'A claims officer has started reviewing your claim.',
            visible: true,
            from,
            to,
            actor: staff(),
            atMs: t,
          });
          addAudit('STATUS_CHANGED', staff(), t, change);
        } else {
          // Back from INFORMATION_REQUESTED: the customer replied
          if (openRequest) {
            openRequest.status = 'RESPONDED';
            openRequest.response = rng.pick(CUSTOMER_RESPONSES);
            openRequest.respondedAt = new Date(t);
            if (missingAtFirst) addDocument(missingAtFirst, t - 5 * MINUTE, openRequest.id);
            openRequest = undefined;
          }
          addEvent({
            type: 'INFO_RESPONDED',
            message: 'Thank you. We received your reply and have resumed your claim.',
            visible: true,
            from,
            to,
            actor: customer,
            atMs: t,
          });
          addAudit('INFO_RESPONDED', customer, t, change);
        }
        break;
      }
      case 'INFORMATION_REQUESTED': {
        const request = rng.pick(INFO_REQUESTS);
        openRequest = {
          id: randomUUID(),
          requestedById: staff().id,
          message: request.message,
          requestedItems: request.items,
          replyByDate: new Date(t + (opts.replyOverdue ? 3 : 7) * DAY),
          status: 'OPEN',
          createdAt: new Date(t),
        };
        infoRequests.push(openRequest);
        addEvent({
          type: 'INFO_REQUESTED',
          message: `We need more information from you: ${request.items.join(', ')}.`,
          visible: true,
          from,
          to,
          actor: staff(),
          atMs: t,
        });
        addAudit('INFO_REQUESTED', staff(), t, { ...change, detail: request.items.join(', ') });
        break;
      }
      case 'ASSESSMENT': {
        const backFromDecision = from === 'DECISION_PENDING';
        if (backFromDecision && decision) {
          decision.resolution = 'SENT_BACK';
          decision.resolutionReason = rng.pick(SENT_BACK_REASONS);
          decision.resolvedById = supervisor.id;
          decision.resolvedAt = new Date(t);
          addAudit('DECISION_CONFIRMED', supervisor, t, {
            before: { recommendation: decision.recommendation },
            after: { resolution: 'SENT_BACK' },
          });
        }
        addEvent({
          type: 'STATUS_CHANGED',
          message: backFromDecision
            ? 'Your claim has gone back for a few more checks.'
            : 'Your claim is now being assessed.',
          visible: true,
          from,
          to,
          actor: backFromDecision ? supervisor : staff(),
          atMs: t,
        });
        addAudit('STATUS_CHANGED', backFromDecision ? supervisor : staff(), t, change);
        break;
      }
      case 'DECISION_PENDING': {
        const recommendation =
          opts.recommend ??
          (willDecline
            ? 'DECLINE'
            : willApprove
              ? opts.override
                ? 'DECLINE'
                : 'APPROVE'
              : rng.chance(0.75)
                ? 'APPROVE'
                : 'DECLINE');
        decision = {
          id: randomUUID(),
          recommendation,
          recommendationReason: rng.pick(
            recommendation === 'APPROVE' ? RECOMMEND_APPROVE_REASONS : RECOMMEND_DECLINE_REASONS,
          ),
          recommendedById: staff().id,
          recommendedAt: new Date(t),
        };
        decisions.push(decision);
        addEvent({
          type: 'RECOMMENDATION_RECORDED',
          message: 'A claims officer recorded a recommendation for a supervisor to confirm.',
          visible: false,
          actor: staff(),
          atMs: t,
        });
        addEvent({
          type: 'STATUS_CHANGED',
          message: 'Your claim is with a supervisor for a decision.',
          visible: true,
          from,
          to,
          actor: staff(),
          atMs: t + 1000,
        });
        addAudit('DECISION_RECOMMENDED', staff(), t, {
          after: { recommendation },
          detail: decision.recommendationReason,
        });
        addAudit('STATUS_CHANGED', staff(), t + 1000, change);
        break;
      }
      case 'APPROVED':
      case 'DECLINED': {
        const approved = to === 'APPROVED';
        if (decision) {
          decision.resolution = approved ? 'APPROVED' : 'DECLINED';
          decision.resolutionReason =
            approved && opts.override
              ? SUPERVISOR_OVERRIDE_REASON
              : rng.pick(SUPERVISOR_CONFIRM_REASONS);
          decision.resolvedById = supervisor.id;
          decision.resolvedAt = new Date(t);
          if (!approved) decision.customerFacingReason = rng.pick(CUSTOMER_DECLINE_REASONS);
        }
        addEvent({
          type: 'DECISION_MADE',
          message: approved
            ? 'Good news: your claim has been approved. We will contact you about the next steps.'
            : `We are unable to approve your claim. Reason: ${decision?.customerFacingReason ?? 'see your claim for details'}`,
          visible: true,
          from,
          to,
          actor: supervisor,
          atMs: t,
        });
        addAudit('DECISION_CONFIRMED', supervisor, t, {
          before: { recommendation: decision?.recommendation ?? null },
          after: { resolution: approved ? 'APPROVED' : 'DECLINED' },
          detail: approved && opts.override ? 'Override of the officer recommendation' : undefined,
        });
        addAudit('STATUS_CHANGED', supervisor, t + 1000, change);
        break;
      }
      case 'SETTLEMENT_RECORDED': {
        addEvent({
          type: 'STATUS_CHANGED',
          message: 'Settlement has been recorded for your claim.',
          visible: true,
          from,
          to,
          actor: staff(),
          atMs: t,
        });
        addAudit('STATUS_CHANGED', staff(), t, change);
        break;
      }
      case 'CLOSED': {
        addEvent({
          type: 'STATUS_CHANGED',
          message: 'Your claim is now closed.',
          visible: true,
          from,
          to,
          actor: staff(),
          atMs: t,
        });
        addAudit('STATUS_CHANGED', staff(), t, change);
        break;
      }
      default:
        break;
    }
  }

  // ---- Internal notes (never visible to customers) ----
  const notes: Prisma.InternalNoteUncheckedCreateWithoutClaimInput[] = [];
  if (officer && path.length > 1) {
    const reviewedFurther = path.includes('ASSESSMENT') || path.includes('INFORMATION_REQUESTED');
    const noteCount = reviewedFurther ? 2 : rng.chance(0.6) ? 1 : 0;
    const windowStart = timeAt(1) + 30 * MINUTE;
    const windowEnd =
      path.length - 1 === 1 ? now - 10 * MINUTE : timeAt(path.length - 1) - 10 * MINUTE;
    if (windowEnd > windowStart) {
      for (let n = 0; n < noteCount; n++) {
        const at = windowStart + rng.next() * (windowEnd - windowStart);
        const body = rng.pick(NOTE_TEXTS);
        notes.push({ id: randomUUID(), authorId: officer.id, body, createdAt: new Date(at) });
        addEvent({
          type: 'NOTE_ADDED',
          message: 'An internal note was added.',
          visible: false,
          actor: officer,
          atMs: at,
        });
        addAudit('NOTE_ADDED', officer, at, { detail: 'Internal note added' });
      }
    }
  }
  // ---- Documents the customer uploaded while preparing the claim ----
  const uploadsEndAt = isDraft ? now : submittedAtMs;
  const uploadAt = (): number =>
    createdAtMs + docRng.float(0.2, 0.9) * (uploadsEndAt - createdAtMs);
  if (isDraft) {
    const first = requiredItems[0];
    if ((opts.wizardStep ?? 1) >= 3 && first) addDocument(first, uploadAt());
  } else {
    for (const item of requiredItems) {
      if (item === missingAtFirst || item === stillMissing) continue;
      addDocument(item, uploadAt());
    }
    for (const item of optionalItems) if (docRng.chance(0.5)) addDocument(item, uploadAt());
  }

  events.sort((a, b) => a.atMs - b.atMs);

  // ---- Notifications and simulated emails from visible events ----
  const notifications: Prisma.NotificationUncheckedCreateWithoutClaimInput[] = [];
  const outbox: Prisma.OutboxMessageCreateManyInput[] = [];
  const TITLES: Partial<Record<EventType, string>> = {
    STATUS_CHANGED: 'Your claim has an update',
    INFO_REQUESTED: 'Action needed on your claim',
    DECISION_MADE: 'A decision has been made on your claim',
    ASSIGNED: 'Your claim has been assigned',
  };
  for (const event of events) {
    const title = TITLES[event.type];
    if (!event.visible || !title) continue;
    const stillOpenRequest =
      event.type === 'INFO_REQUESTED' && row.status === 'INFORMATION_REQUESTED';
    const isRecent = now - event.atMs < 2 * DAY;
    notifications.push({
      id: randomUUID(),
      userId: customer.id,
      type:
        event.type === 'STATUS_CHANGED' ||
        event.type === 'ASSIGNED' ||
        event.type === 'INFO_REQUESTED' ||
        event.type === 'DECISION_MADE'
          ? event.type
          : 'GENERAL',
      title,
      body: event.message,
      readAt: isRecent || stillOpenRequest ? null : new Date(event.atMs + 3 * 60 * MINUTE),
      createdAt: new Date(event.atMs),
    });
    if (event.type === 'INFO_REQUESTED' || event.type === 'DECISION_MADE') {
      outbox.push({
        channel: 'EMAIL',
        toAddress: customer.email,
        subject: title,
        body: `[SIMULATED: this email was not sent] ${event.message}`,
        userId: customer.id,
        claimId: id,
        createdAt: new Date(event.atMs),
      });
    }
  }

  // ---- Draft details, by how far through the wizard the customer got ----
  const wizardStep = isDraft ? (opts.wizardStep ?? 1) : 4;
  const hasIncident = !isDraft || wizardStep >= 2;
  const hasDetails = !isDraft || wizardStep >= 3;
  const incidentDate = !hasIncident
    ? null
    : (original?.incidentDate ??
      startOfUtcDay((isDraft ? now : submittedAtMs) - rng.float(1, 10) * DAY));
  const [minLoss, maxLoss] = profile.lossRange;

  // ---- Key dates for the NIC clock ----
  const approvedAtMs = idxApproved >= 0 ? timeAt(idxApproved) : null;
  const voucherSignedAtMs =
    approvedAtMs === null
      ? null
      : idxSettled >= 0
        ? approvedAtMs + voucherDelayDays * DAY
        : opts.voucherSignedDaysAgo !== undefined
          ? now - opts.voucherSignedDaysAgo * DAY
          : null;
  if (voucherSignedAtMs !== null && approvedAtMs !== null && voucherSignedAtMs < approvedAtMs) {
    throw new Error(`Plan row ${rowNumber}: voucherSignedDaysAgo is longer than inCurrentDays`);
  }

  // ---- Assemble the claim ----
  const claim: Prisma.ClaimUncheckedCreateInput = {
    id,
    reference,
    status: row.status,
    priority,
    claimTypeId,
    customerId: customer.id,
    assignedOfficerId: officer?.id ?? null,
    policyNumber: hasIncident ? policyNumber : null,
    incidentDate,
    incidentLocation: hasIncident ? rng.pick(LOCATIONS) : null,
    incidentDescription: hasDetails ? rng.pick(profile.descriptions) : null,
    vehicleRegistration: hasDetails ? vehicle : null,
    estimatedLossGhs: hasDetails ? Math.round(rng.int(minLoss, maxLoss) / 50) * 50 : null,
    wizardStep,
    consentAcceptedAt: isDraft ? null : new Date(submittedAtMs),
    createdAt: new Date(createdAtMs),
    updatedAt: new Date(Math.max(enteredCurrentMs, ...events.map((e) => e.atMs))),
    submittedAt: isDraft ? null : new Date(submittedAtMs),
    statusChangedAt: new Date(enteredCurrentMs),
    liabilityAdmittedAt: approvedAtMs === null ? null : new Date(approvedAtMs),
    dischargeVoucherSignedAt: voucherSignedAtMs === null ? null : new Date(voucherSignedAtMs),
    settlementRecordedAt: idxSettled >= 0 ? new Date(timeAt(idxSettled)) : null,
    closedAt: idxClosed >= 0 ? new Date(timeAt(idxClosed)) : null,
    events: {
      create: events.map((event) => ({
        type: event.type,
        message: event.message,
        visibleToCustomer: event.visible,
        fromStatus: event.from ?? null,
        toStatus: event.to ?? null,
        actorId: event.actor?.id ?? null,
        createdAt: new Date(event.atMs),
      })),
    },
    informationRequests: { create: infoRequests },
    decisions: { create: decisions },
    internalNotes: { create: notes },
    notifications: { create: notifications },
  };

  return { claim, audit, outbox, customer, policyNumber, vehicle, incidentDate, documents, files };
}
