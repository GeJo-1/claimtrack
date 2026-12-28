/**
 * ============================================================
 * FILE: server/src/claimTypes/claimTypeSettings.ts
 * PURPOSE: What an administrator may change about claim types: their name and description, whether they are
 *   offered to customers, and the checklist of documents each one asks for.
 * USED BY: server/src/routes/claimTypeSettings.ts (every route there needs the "settings:manage" permission).
 * HOW IT WORKS (plain English): 1) the CODE of a type is fixed and types are never created or deleted here,
 *   because the claim wizard and the seeded demo claims depend on them 2) switching a type OFF only hides it
 *   from customers who are starting a NEW claim; claims that already use it carry on untouched, and at least
 *   one type must always stay on so customers can still start a claim 3) two types cannot share a name, and
 *   two items on one checklist cannot share a name 4) an item that customers have already uploaded files
 *   against cannot be removed (the files would lose the link to what they were for); it can be renamed or made
 *   optional instead 5) a checklist holds at most MAX_CHECKLIST_ITEMS items 6) every change is made in one
 *   database transaction together with its audit entry (action "Settings changed"), so nothing changes without
 *   a record 7) every function returns the whole updated type, so the screen can redraw it at once.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist); Section 5.4 (audit)
 * ============================================================
 */

import {
  MAX_CHECKLIST_ITEMS,
  type AuthUser,
  type ChecklistItemInput,
  type ClaimTypeDetailsInput,
  type ClaimTypeSettingsResponse,
  type ClaimTypeSettingsRow,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { isUniqueViolation } from '../db/errors';
import { prisma, type Db } from '../db/prisma';
import { AppError, conflict, notFound } from '../errors/AppError';

// ------------------------------------------------------------
// SECTION 1: Reading
// ------------------------------------------------------------
const TYPE_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  icon: true,
  isActive: true,
  _count: { select: { claims: true } },
  requiredDocuments: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      name: true,
      description: true,
      isRequired: true,
      _count: { select: { documents: true } },
    },
  },
} as const;

type TypeData = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  icon: string;
  isActive: boolean;
  _count: { claims: number };
  requiredDocuments: {
    id: string;
    name: string;
    description: string | null;
    isRequired: boolean;
    _count: { documents: number };
  }[];
};

function toRow(data: TypeData): ClaimTypeSettingsRow {
  return {
    id: data.id,
    code: data.code,
    name: data.name,
    description: data.description,
    icon: data.icon,
    isActive: data.isActive,
    claimCount: data._count.claims,
    checklist: data.requiredDocuments.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      isRequired: item.isRequired,
      fileCount: item._count.documents,
    })),
  };
}

/** Every claim type with its checklist, in the order customers see them. */
export async function listClaimTypes(): Promise<ClaimTypeSettingsResponse> {
  const types = await prisma.claimType.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: TYPE_SELECT,
  });
  return { claimTypes: types.map(toRow) };
}

/** One claim type, or a 404. */
async function loadType(db: Db, id: string): Promise<ClaimTypeSettingsRow> {
  const data = await db.claimType.findUnique({ where: { id }, select: TYPE_SELECT });
  if (!data) throw notFound('We could not find that claim type.');
  return toRow(data);
}

// ------------------------------------------------------------
// SECTION 2: Small helpers
// ------------------------------------------------------------
const FIELD_MESSAGE = 'Please check the highlighted fields.';

const nameTaken = (what: string): AppError =>
  new AppError(409, 'CONFLICT', FIELD_MESSAGE, {
    name: [`That name is already used by another ${what}.`],
  });

/** Writes the audit entry for one change. Never contains anything but names and the yes/no setting. */
function audit(
  db: Db,
  admin: AuthUser,
  entityType: 'ClaimType' | 'RequiredDocument',
  entityId: string,
  detail: string,
  requestId: string,
  before?: Record<string, string | boolean | null>,
  after?: Record<string, string | boolean | null>,
): Promise<void> {
  return writeAudit(db, {
    action: 'SETTINGS_CHANGED',
    actor: actorFromUser(admin),
    entityType,
    entityId,
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
    detail: `${detail} (request ${requestId})`.slice(0, 300),
  });
}

// ------------------------------------------------------------
// SECTION 3: The claim type itself
// ------------------------------------------------------------
/** Changes a type's name and description. */
export async function updateDetails(
  admin: AuthUser,
  id: string,
  input: ClaimTypeDetailsInput,
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.claimType.findUnique({
      where: { id },
      select: { name: true, description: true },
    });
    if (!before) throw notFound('We could not find that claim type.');

    const twin = await tx.claimType.findFirst({
      where: { id: { not: id }, name: { equals: input.name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (twin) throw nameTaken('claim type');

    const changed =
      before.name !== input.name || (before.description ?? null) !== (input.description ?? null);
    if (changed) {
      await tx.claimType.update({
        where: { id },
        data: { name: input.name, description: input.description },
      });
      await audit(
        tx,
        admin,
        'ClaimType',
        id,
        `Claim type "${before.name}" edited`,
        requestId,
        { name: before.name, description: before.description },
        { name: input.name, description: input.description },
      );
    }
    return loadType(tx, id);
  });
}

/** Switches a type on or off for NEW claims. Existing claims are not touched. */
export async function setActive(
  admin: AuthUser,
  id: string,
  isActive: boolean,
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  return prisma.$transaction(async (tx) => {
    const type = await tx.claimType.findUnique({
      where: { id },
      select: { name: true, isActive: true },
    });
    if (!type) throw notFound('We could not find that claim type.');
    if (type.isActive === isActive) return loadType(tx, id); // nothing to change, nothing to record

    if (!isActive) {
      const others = await tx.claimType.count({ where: { isActive: true, id: { not: id } } });
      if (others === 0)
        throw conflict(
          'At least one claim type must stay switched on, so customers can start a claim.',
        );
    }

    await tx.claimType.update({ where: { id }, data: { isActive } });
    await audit(
      tx,
      admin,
      'ClaimType',
      id,
      `Claim type "${type.name}" ${isActive ? 'switched on' : 'switched off'} for new claims`,
      requestId,
      { isActive: type.isActive },
      { isActive },
    );
    return loadType(tx, id);
  });
}

// ------------------------------------------------------------
// SECTION 4: The checklist
// ------------------------------------------------------------
/** The item must belong to THIS type (an id from another type finds nothing). */
async function loadItem(db: Db, typeId: string, documentId: string) {
  const item = await db.requiredDocument.findFirst({
    where: { id: documentId, claimTypeId: typeId },
    select: { id: true, name: true, description: true, isRequired: true },
  });
  if (!item) throw notFound('We could not find that checklist item.');
  return item;
}

/** Another item of the same type already has this name (capitals ignored). */
async function nameUsedInChecklist(
  db: Db,
  typeId: string,
  name: string,
  exceptId?: string,
): Promise<boolean> {
  const twin = await db.requiredDocument.findFirst({
    where: {
      claimTypeId: typeId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return twin !== null;
}

/** Adds an item at the end of a type's checklist. */
export async function addItem(
  admin: AuthUser,
  typeId: string,
  input: ChecklistItemInput,
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  try {
    return await prisma.$transaction(async (tx) => {
      const type = await tx.claimType.findUnique({ where: { id: typeId }, select: { name: true } });
      if (!type) throw notFound('We could not find that claim type.');

      const count = await tx.requiredDocument.count({ where: { claimTypeId: typeId } });
      if (count >= MAX_CHECKLIST_ITEMS)
        throw conflict(`A checklist can hold at most ${MAX_CHECKLIST_ITEMS} items.`);
      if (await nameUsedInChecklist(tx, typeId, input.name))
        throw nameTaken('item on this checklist');

      const last = await tx.requiredDocument.aggregate({
        where: { claimTypeId: typeId },
        _max: { sortOrder: true },
      });
      const created = await tx.requiredDocument.create({
        data: {
          claimTypeId: typeId,
          name: input.name,
          description: input.description,
          isRequired: input.isRequired,
          sortOrder: (last._max.sortOrder ?? 0) + 1,
        },
        select: { id: true },
      });
      await audit(
        tx,
        admin,
        'RequiredDocument',
        created.id,
        `Added "${input.name}" (${input.isRequired ? 'required' : 'optional'}) to the "${type.name}" checklist`,
        requestId,
        undefined,
        { name: input.name, description: input.description, isRequired: input.isRequired },
      );
      return loadType(tx, typeId);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken('item on this checklist');
    throw error;
  }
}

/** Changes an item's name, hint or required switch. */
export async function editItem(
  admin: AuthUser,
  typeId: string,
  documentId: string,
  input: ChecklistItemInput,
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  try {
    return await prisma.$transaction(async (tx) => {
      const type = await tx.claimType.findUnique({ where: { id: typeId }, select: { name: true } });
      if (!type) throw notFound('We could not find that claim type.');
      const before = await loadItem(tx, typeId, documentId);
      if (await nameUsedInChecklist(tx, typeId, input.name, documentId))
        throw nameTaken('item on this checklist');

      const changed =
        before.name !== input.name ||
        (before.description ?? null) !== (input.description ?? null) ||
        before.isRequired !== input.isRequired;
      if (changed) {
        await tx.requiredDocument.update({
          where: { id: documentId },
          data: { name: input.name, description: input.description, isRequired: input.isRequired },
        });
        await audit(
          tx,
          admin,
          'RequiredDocument',
          documentId,
          `Edited "${before.name}" on the "${type.name}" checklist`,
          requestId,
          { name: before.name, description: before.description, isRequired: before.isRequired },
          { name: input.name, description: input.description, isRequired: input.isRequired },
        );
      }
      return loadType(tx, typeId);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken('item on this checklist');
    throw error;
  }
}

/** Removes an item, unless customers have already uploaded files against it. */
export async function removeItem(
  admin: AuthUser,
  typeId: string,
  documentId: string,
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  return prisma.$transaction(async (tx) => {
    const type = await tx.claimType.findUnique({ where: { id: typeId }, select: { name: true } });
    if (!type) throw notFound('We could not find that claim type.');
    const item = await loadItem(tx, typeId, documentId);

    const files = await tx.claimDocument.count({ where: { requiredDocumentId: documentId } });
    if (files > 0) {
      throw conflict(
        `Customers have uploaded ${files} ${files === 1 ? 'file' : 'files'} for "${item.name}", so it cannot be removed. Make it optional or rename it instead.`,
      );
    }

    await tx.requiredDocument.delete({ where: { id: documentId } });
    await audit(
      tx,
      admin,
      'RequiredDocument',
      documentId,
      `Removed "${item.name}" from the "${type.name}" checklist`,
      requestId,
      { name: item.name, description: item.description, isRequired: item.isRequired },
    );
    return loadType(tx, typeId);
  });
}

/** Puts the checklist in a new order. The list must contain every item of the type exactly once. */
export async function reorderItems(
  admin: AuthUser,
  typeId: string,
  ids: string[],
  requestId: string,
): Promise<ClaimTypeSettingsRow> {
  return prisma.$transaction(async (tx) => {
    const type = await tx.claimType.findUnique({ where: { id: typeId }, select: { name: true } });
    if (!type) throw notFound('We could not find that claim type.');

    const current = await tx.requiredDocument.findMany({
      where: { claimTypeId: typeId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true },
    });
    const sameItems =
      ids.length === current.length &&
      new Set(ids).size === ids.length &&
      current.every((item) => ids.includes(item.id));
    if (!sameItems)
      throw conflict('The checklist has changed. Please reload the page and try again.');

    const unchanged = current.every((item, index) => item.id === ids[index]);
    if (!unchanged) {
      for (const [index, id] of ids.entries()) {
        await tx.requiredDocument.update({ where: { id }, data: { sortOrder: index + 1 } });
      }
      const names = new Map(current.map((item) => [item.id, item.name]));
      await audit(
        tx,
        admin,
        'ClaimType',
        typeId,
        `Reordered the "${type.name}" checklist`,
        requestId,
        { order: current.map((item) => item.name).join(' > ') },
        { order: ids.map((id) => names.get(id) ?? '').join(' > ') },
      );
    }
    return loadType(tx, typeId);
  });
}
