/**
 * ============================================================
 * FILE: server/src/settings/adminSettings.ts
 * PURPOSE: What an administrator may change in the system settings: the NIC deadline rules, and the list of
 *   public holidays that do not count as working days.
 * USED BY: server/src/routes/settings.ts (every route there needs the "settings:manage" permission).
 * HOW IT WORKS (plain English): 1) the rules are saved as ONE stored setting (named "sla.rules", the same name
 *   the deadline clock reads in sla/loadSlaConfig.ts), so a change applies to the very next screen that works
 *   out a deadline; deadlines are worked out when a screen asks, so changing a rule or a holiday moves the
 *   deadline of claims that are already running too 2) saving rules identical to the ones in force changes
 *   nothing and writes no audit entry 3) two holidays cannot share a date 4) every change is made in one
 *   database transaction together with its audit entry (action "Settings changed", with what it was and what
 *   it became), so nothing changes without a record 5) each change is written as a small "apply" function that
 *   takes the database handle it should use; the tests run these inside a transaction they undo afterwards, so
 *   no test ever changes the settings other tests are reading 6) every function returns the whole settings
 *   (rules, defaults, holidays), so the screen can redraw at once.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, rules and holidays configurable; Section 5.4 (audit)
 * ============================================================
 */

import {
  DEFAULT_SLA_RULES,
  type AuthUser,
  type HolidayInput,
  type HolidayRow,
  type SettingsResponse,
  type SlaRules,
  type SlaRulesInput,
} from '@claimtrack/shared';
import { actorFromUser, writeAudit } from '../audit/writeAudit';
import { isUniqueViolation } from '../db/errors';
import { prisma, type Db } from '../db/prisma';
import { AppError, notFound } from '../errors/AppError';
import { mergeSlaRules, SLA_SETTING_KEY } from '../sla/loadSlaConfig';

// ------------------------------------------------------------
// SECTION 1: Reading
// ------------------------------------------------------------
const dayKey = (moment: Date): string => moment.toISOString().slice(0, 10);

const toDate = (key: string): Date => new Date(`${key}T00:00:00.000Z`);

/** The rules in force, the defaults and every holiday (earliest first). */
export async function getSettings(db: Db = prisma): Promise<SettingsResponse> {
  const [setting, days] = await Promise.all([
    db.appSetting.findUnique({ where: { key: SLA_SETTING_KEY }, select: { value: true } }),
    db.publicHoliday.findMany({
      orderBy: { date: 'asc' },
      select: { id: true, date: true, name: true },
    }),
  ]);
  const holidays: HolidayRow[] = days.map((day) => ({
    id: day.id,
    date: dayKey(day.date),
    name: day.name,
  }));
  return {
    rules: mergeSlaRules(setting?.value),
    defaults: { ...DEFAULT_SLA_RULES, workingWeekdays: [...DEFAULT_SLA_RULES.workingWeekdays] },
    holidays,
  };
}

// ------------------------------------------------------------
// SECTION 2: The deadline rules
// ------------------------------------------------------------
const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** Rules with the weekdays in order, so two lists with the same days always compare equal. */
function normalised(rules: SlaRules): SlaRules {
  return { ...rules, workingWeekdays: [...rules.workingWeekdays].sort((a, b) => a - b) };
}

/** A short sentence listing only what changed, for the audit entry. */
function describeChanges(before: SlaRules, after: SlaRules): string {
  const parts: string[] = [];
  const note = (label: string, from: string | number, to: string | number): void => {
    if (from !== to) parts.push(`${label} ${from} → ${to}`);
  };
  note('discharge voucher days', before.dischargeVoucherDays, after.dischargeVoucherDays);
  note(
    'discharge voucher counted in',
    before.dischargeVoucherDayType,
    after.dischargeVoucherDayType,
  );
  note('payment working days', before.paymentWorkingDays, after.paymentWorkingDays);
  note('amber at', before.amberWhenDaysLeft, after.amberWhenDaysLeft);
  note('red at', before.redWhenDaysLeft, after.redWhenDaysLeft);
  const days = (rules: SlaRules): string =>
    rules.workingWeekdays.map((day) => WEEKDAY_NAMES[day - 1] ?? '?').join(' ');
  note('working days', days(before), days(after));
  return parts.join('; ');
}

/** Saves the rules using the given database handle. Does nothing, and records nothing, when they are unchanged. */
export async function applyRules(
  db: Db,
  admin: AuthUser,
  input: SlaRulesInput,
  requestId: string,
): Promise<void> {
  const stored = await db.appSetting.findUnique({
    where: { key: SLA_SETTING_KEY },
    select: { value: true },
  });
  const before = normalised(mergeSlaRules(stored?.value));
  const after = normalised(input);
  if (JSON.stringify(before) === JSON.stringify(after)) return;

  await db.appSetting.upsert({
    where: { key: SLA_SETTING_KEY },
    update: { value: after, updatedById: admin.id },
    create: { key: SLA_SETTING_KEY, value: after, updatedById: admin.id },
  });
  await writeAudit(db, {
    action: 'SETTINGS_CHANGED',
    actor: actorFromUser(admin),
    entityType: 'AppSetting',
    entityId: SLA_SETTING_KEY,
    before,
    after,
    detail:
      `NIC deadline rules changed: ${describeChanges(before, after)} (request ${requestId})`.slice(
        0,
        300,
      ),
  });
}

/** Changes the deadline rules, then returns the settings as they now stand. */
export async function saveRules(
  admin: AuthUser,
  input: SlaRulesInput,
  requestId: string,
): Promise<SettingsResponse> {
  return prisma.$transaction(async (tx) => {
    await applyRules(tx, admin, input, requestId);
    return getSettings(tx);
  });
}

// ------------------------------------------------------------
// SECTION 3: Public holidays
// ------------------------------------------------------------
const FIELD_MESSAGE = 'Please check the highlighted fields.';

const dateTaken = (): AppError =>
  new AppError(409, 'CONFLICT', FIELD_MESSAGE, {
    date: ['There is already a public holiday on that date.'],
  });

function holidayAudit(
  db: Db,
  admin: AuthUser,
  id: string,
  detail: string,
  requestId: string,
  before?: { date: string; name: string },
  after?: { date: string; name: string },
): Promise<void> {
  return writeAudit(db, {
    action: 'SETTINGS_CHANGED',
    actor: actorFromUser(admin),
    entityType: 'PublicHoliday',
    entityId: id,
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
    detail: `${detail} (request ${requestId})`.slice(0, 300),
  });
}

/** Adds a holiday using the given database handle. */
export async function applyAddHoliday(
  db: Db,
  admin: AuthUser,
  input: HolidayInput,
  requestId: string,
): Promise<void> {
  const taken = await db.publicHoliday.findUnique({
    where: { date: toDate(input.date) },
    select: { id: true },
  });
  if (taken) throw dateTaken();
  const created = await db.publicHoliday.create({
    data: { date: toDate(input.date), name: input.name },
    select: { id: true },
  });
  await holidayAudit(
    db,
    admin,
    created.id,
    `Public holiday added: ${input.name} on ${input.date}`,
    requestId,
    undefined,
    { date: input.date, name: input.name },
  );
}

/** Changes a holiday's date or name using the given database handle. */
export async function applyEditHoliday(
  db: Db,
  admin: AuthUser,
  id: string,
  input: HolidayInput,
  requestId: string,
): Promise<void> {
  const found = await db.publicHoliday.findUnique({
    where: { id },
    select: { date: true, name: true },
  });
  if (!found) throw notFound('We could not find that public holiday.');
  const before = { date: dayKey(found.date), name: found.name };
  if (before.date === input.date && before.name === input.name) return; // nothing to change, nothing to record

  const twin = await db.publicHoliday.findFirst({
    where: { id: { not: id }, date: toDate(input.date) },
    select: { id: true },
  });
  if (twin) throw dateTaken();

  await db.publicHoliday.update({
    where: { id },
    data: { date: toDate(input.date), name: input.name },
  });
  await holidayAudit(
    db,
    admin,
    id,
    `Public holiday changed: ${before.name} (${before.date}) → ${input.name} (${input.date})`,
    requestId,
    before,
    { date: input.date, name: input.name },
  );
}

/** Removes a holiday using the given database handle. */
export async function applyRemoveHoliday(
  db: Db,
  admin: AuthUser,
  id: string,
  requestId: string,
): Promise<void> {
  const found = await db.publicHoliday.findUnique({
    where: { id },
    select: { date: true, name: true },
  });
  if (!found) throw notFound('We could not find that public holiday.');
  const before = { date: dayKey(found.date), name: found.name };
  await db.publicHoliday.delete({ where: { id } });
  await holidayAudit(
    db,
    admin,
    id,
    `Public holiday removed: ${before.name} (${before.date})`,
    requestId,
    before,
  );
}

/** Runs one change and its audit entry in a single transaction, then returns the settings as they now stand. */
async function inOneTransaction(change: (tx: Db) => Promise<void>): Promise<SettingsResponse> {
  try {
    return await prisma.$transaction(async (tx) => {
      await change(tx);
      return getSettings(tx);
    });
  } catch (error) {
    // Two people adding the same date at the same moment: the database refuses the second.
    if (isUniqueViolation(error)) throw dateTaken();
    throw error;
  }
}

export const addHoliday = (admin: AuthUser, input: HolidayInput, requestId: string) =>
  inOneTransaction((tx) => applyAddHoliday(tx, admin, input, requestId));

export const editHoliday = (admin: AuthUser, id: string, input: HolidayInput, requestId: string) =>
  inOneTransaction((tx) => applyEditHoliday(tx, admin, id, input, requestId));

export const removeHoliday = (admin: AuthUser, id: string, requestId: string) =>
  inOneTransaction((tx) => applyRemoveHoliday(tx, admin, id, requestId));
