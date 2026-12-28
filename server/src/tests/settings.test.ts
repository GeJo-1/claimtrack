/**
 * ============================================================
 * FILE: server/src/tests/settings.test.ts
 * PURPOSE: Proves the administrator's settings are safe: only administrators can use them, bad entries are
 *   refused, unchanged saves record nothing, and every real change (deadline rules, public holidays) is
 *   recorded with what it was and what it became.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): other test files run at the same time and read the SAME deadline rules and
 *   holiday list (the dashboard, the SLA monitor and the queue use them), so this file must never leave a
 *   change behind, not even for a moment. So: 1) the checks that go through the real web addresses are the
 *   ones that change nothing (refusals, bad entries, saving the rules already in force) 2) the checks that DO
 *   change settings run the real "apply" functions inside a database transaction that this test undoes at
 *   the end, which other tests can never see. A session for the other roles is created directly in the
 *   database, so the test needs only one real sign-in.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, configurable; Section 5.4 (audit); Section 5.2 (roles)
 * ============================================================
 */

import {
  CSRF_HEADER_NAME,
  DEFAULT_SLA_RULES,
  type AuthUser,
  type SettingsResponse,
} from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSession } from '../auth/sessions';
import type { Db } from '../db/prisma';
import {
  applyAddHoliday,
  applyEditHoliday,
  applyRemoveHoliday,
  applyRules,
  getSettings,
} from '../settings/adminSettings';
import { app, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

// ------------------------------------------------------------
// SECTION 1: Helpers
// ------------------------------------------------------------
const BASE = '/api/settings';
const NOBODY = '00000000-0000-0000-0000-000000000000';

let admin: Session;
let adminUser: AuthUser;

const get = () => admin.agent.get(BASE);
const put = (url: string, body: unknown) =>
  admin.agent
    .put(url)
    .set(CSRF_HEADER_NAME, admin.csrfToken)
    .send(body as object);
const post = (url: string, body: unknown) =>
  admin.agent
    .post(url)
    .set(CSRF_HEADER_NAME, admin.csrfToken)
    .send(body as object);
const del = (url: string) => admin.agent.delete(url).set(CSRF_HEADER_NAME, admin.csrfToken);

const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

const settingsAuditCount = () => prisma.auditLog.count({ where: { action: 'SETTINGS_CHANGED' } });

/** A session for a demo account, made directly so no real sign-in (and no rate limit) is used. */
async function cookieFor(email: string): Promise<{ cookie: string; csrfToken: string }> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const session = await createSession(prisma, user.id);
  return { cookie: `ct_session=${session.token}`, csrfToken: session.csrfToken };
}

class Undo extends Error {}

/** Runs the work inside a transaction and then undoes it, so nothing the work changed is ever visible to others. */
async function undoneAfter<T>(work: (tx: Db) => Promise<T>): Promise<T> {
  let outcome: { value: T } | undefined;
  try {
    await prisma.$transaction(async (tx) => {
      outcome = { value: await work(tx) };
      throw new Undo();
    });
  } catch (error) {
    if (!(error instanceof Undo)) throw error;
  }
  if (!outcome) throw new Error('The work did not finish.');
  return outcome.value;
}

beforeAll(async () => {
  admin = await signIn(EMAILS.admin);
  const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAILS.admin } });
  adminUser = {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
  } as AuthUser;
});

// ------------------------------------------------------------
// SECTION 2: Who may use it
// ------------------------------------------------------------
describe('only administrators can use the settings', () => {
  it('refuses a stranger', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
  });

  it.each([
    { role: 'CUSTOMER', email: EMAILS.customer },
    { role: 'CLAIMS_OFFICER', email: EMAILS.officer },
    { role: 'SUPERVISOR', email: EMAILS.supervisor },
  ])('refuses a $role for reading and for changing', async ({ email }) => {
    const person = await cookieFor(email);
    expect((await request(app).get(BASE).set('Cookie', person.cookie)).status).toBe(403);

    for (const attempt of [
      request(app).put(`${BASE}/sla-rules`).send(DEFAULT_SLA_RULES),
      request(app).post(`${BASE}/holidays`).send({ date: '2098-01-01', name: 'Hijacked' }),
      request(app).delete(`${BASE}/holidays/${NOBODY}`),
    ]) {
      const res = await attempt
        .set('Cookie', person.cookie)
        .set(CSRF_HEADER_NAME, person.csrfToken);
      expect(res.status).toBe(403);
      expect(errorCode(res.body)).toBe('FORBIDDEN');
    }
  });

  it('refuses a forged request that has no CSRF token', async () => {
    const res = await admin.agent.put(`${BASE}/sla-rules`).send(DEFAULT_SLA_RULES);
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });
});

// ------------------------------------------------------------
// SECTION 3: Reading
// ------------------------------------------------------------
describe('reading the settings', () => {
  it('gives the rules in force, the defaults and the holidays, earliest first', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = res.body as SettingsResponse;

    expect(body.defaults).toEqual(DEFAULT_SLA_RULES);
    expect(body.rules.workingWeekdays.length).toBeGreaterThan(0);
    expect(body.holidays.map((day) => day.date)).toContain('2026-12-25');
    const dates = body.holidays.map((day) => day.date);
    expect(dates).toEqual([...dates].sort());
    for (const day of body.holidays) expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ------------------------------------------------------------
// SECTION 4: The deadline rules
// ------------------------------------------------------------
describe('the deadline rules', () => {
  it('refuses bad entries and says which field is wrong', async () => {
    const res = await put(`${BASE}/sla-rules`, {
      ...DEFAULT_SLA_RULES,
      dischargeVoucherDays: 0,
      amberWhenDaysLeft: 1,
      redWhenDaysLeft: 3,
      workingWeekdays: [],
    });
    expect(res.status).toBe(400);
    const fields = Object.keys(fieldErrors(res.body));
    expect(fields).toEqual(
      expect.arrayContaining(['dischargeVoucherDays', 'redWhenDaysLeft', 'workingWeekdays']),
    );
  });

  it('writes nothing and records nothing when the rules sent are the ones already in force', async () => {
    const current = ((await get()).body as SettingsResponse).rules;
    const before = await settingsAuditCount();

    const res = await put(`${BASE}/sla-rules`, current);
    expect(res.status).toBe(200);
    expect((res.body as SettingsResponse).rules).toEqual(current);
    expect(await settingsAuditCount()).toBe(before);
  });

  it('saves a change, records what it was and what it became, and applies it straight away', async () => {
    const result = await undoneAfter(async (tx) => {
      const where = { action: 'SETTINGS_CHANGED', entityId: 'sla.rules' } as const;
      const first = await getSettings(tx);
      const changed = {
        ...first.rules,
        dischargeVoucherDays: first.rules.dischargeVoucherDays + 1,
        workingWeekdays: [1, 2, 3, 4, 5, 6],
      };
      const countBefore = await tx.auditLog.count({ where });

      await applyRules(tx, adminUser, changed, 'test-request');
      const countAfterChange = await tx.auditLog.count({ where });
      const entry = await tx.auditLog.findFirst({ where, orderBy: { id: 'desc' } });
      const now = await getSettings(tx);

      // Saving the same rules again changes nothing and adds no second entry.
      await applyRules(tx, adminUser, changed, 'test-request-2');
      const countAfterRepeat = await tx.auditLog.count({ where });

      return { first, now, entry, countBefore, countAfterChange, countAfterRepeat };
    });

    expect(result.now.rules.dischargeVoucherDays).toBe(result.first.rules.dischargeVoucherDays + 1);
    expect(result.now.rules.workingWeekdays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.entry?.actorId).toBe(adminUser.id);
    expect(result.entry?.detail).toContain('discharge voucher days');
    expect(result.entry?.detail).toContain('working days');
    expect(result.entry?.detail).toContain('test-request');
    expect(result.entry?.beforeValue).toMatchObject({
      dischargeVoucherDays: result.first.rules.dischargeVoucherDays,
    });
    expect(result.entry?.afterValue).toMatchObject({
      dischargeVoucherDays: result.first.rules.dischargeVoucherDays + 1,
    });
    // One entry for the change, none for the repeat.
    expect(result.countAfterChange).toBe(result.countBefore + 1);
    expect(result.countAfterRepeat).toBe(result.countAfterChange);

    // The transaction was undone: the real rules did not move.
    expect(((await get()).body as SettingsResponse).rules).toEqual(result.first.rules);
  });
});

// ------------------------------------------------------------
// SECTION 5: Public holidays
// ------------------------------------------------------------
describe('public holidays', () => {
  it('refuses a bad date or name', async () => {
    for (const body of [
      { date: '2098-02-30', name: 'Impossible day' },
      { date: 'soon', name: 'Not a date' },
      { date: '2098-05-05', name: 'A' },
      { date: '2098-05-05' },
    ]) {
      const res = await post(`${BASE}/holidays`, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it('refuses a second holiday on a date that already has one', async () => {
    const res = await post(`${BASE}/holidays`, { date: '2026-12-25', name: 'Duplicate Christmas' });
    expect(res.status).toBe(409);
    expect(fieldErrors(res.body).date?.[0]).toMatch(/already a public holiday/i);

    const christmas = ((await get()).body as SettingsResponse).holidays.find(
      (day) => day.date === '2026-12-25',
    );
    const move = await put(`${BASE}/holidays/${christmas?.id ?? NOBODY}`, {
      date: '2026-12-26', // Boxing Day is already in the list
      name: 'Christmas Day',
    });
    expect(move.status).toBe(409);
  });

  it('answers 404 for a holiday that does not exist', async () => {
    expect(
      (await put(`${BASE}/holidays/${NOBODY}`, { date: '2098-05-05', name: 'Nobody' })).status,
    ).toBe(404);
    expect((await del(`${BASE}/holidays/${NOBODY}`)).status).toBe(404);
  });

  it('writes nothing and records nothing when a holiday is saved unchanged', async () => {
    const christmas = ((await get()).body as SettingsResponse).holidays.find(
      (day) => day.date === '2026-12-25',
    );
    const before = await settingsAuditCount();
    const res = await put(`${BASE}/holidays/${christmas?.id ?? NOBODY}`, {
      date: christmas?.date,
      name: christmas?.name,
    });
    expect(res.status).toBe(200);
    expect(await settingsAuditCount()).toBe(before);
  });

  it('adds, changes and removes a holiday, recording each step', async () => {
    const seen = await undoneAfter(async (tx) => {
      await applyAddHoliday(tx, adminUser, { date: '2098-06-15', name: 'Test holiday' }, 'r1');
      const added = (await getSettings(tx)).holidays.find((day) => day.date === '2098-06-15');
      if (!added) throw new Error('The added holiday is missing.');

      await applyEditHoliday(
        tx,
        adminUser,
        added.id,
        { date: '2098-06-16', name: 'Renamed holiday' },
        'r2',
      );
      const edited = (await getSettings(tx)).holidays.find((day) => day.id === added.id);

      await applyRemoveHoliday(tx, adminUser, added.id, 'r3');
      const gone = (await getSettings(tx)).holidays.some((day) => day.id === added.id);

      const entries = await tx.auditLog.findMany({
        where: { action: 'SETTINGS_CHANGED', entityId: added.id },
        orderBy: { id: 'asc' },
      });
      return { added, edited, gone, entries };
    });

    expect(seen.added).toMatchObject({ date: '2098-06-15', name: 'Test holiday' });
    expect(seen.edited).toMatchObject({ date: '2098-06-16', name: 'Renamed holiday' });
    expect(seen.gone).toBe(false);
    expect(seen.entries.map((entry) => entry.detail)).toEqual([
      expect.stringContaining('added'),
      expect.stringContaining('changed'),
      expect.stringContaining('removed'),
    ]);
    expect(seen.entries[1]?.beforeValue).toEqual({ date: '2098-06-15', name: 'Test holiday' });
    expect(seen.entries[1]?.afterValue).toEqual({ date: '2098-06-16', name: 'Renamed holiday' });
    expect(seen.entries.every((entry) => entry.actorId === adminUser.id)).toBe(true);

    // The transaction was undone: the list the others read never held the test holiday.
    const real = ((await get()).body as SettingsResponse).holidays;
    expect(real.some((day) => day.date.startsWith('2098'))).toBe(false);
  });
});
