/**
 * ============================================================
 * FILE: server/src/tests/audit.test.ts
 * PURPOSE: Tests the audit viewer and the audit log's tamper resistance.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): checks who may read the log, the filters and paging, that nothing
 *   sensitive leaks into it, and that even the application's own database connection cannot edit or
 *   delete an entry.
 * RELATED REQUIREMENT: Section 5.4 (audit trail); Goal 4 (accountability)
 * ============================================================
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, EMAILS, prisma, signIn, type Session } from './helpers';

let customer: Session, officer: Session, supervisor: Session, admin: Session;
const ids = (body: { entries: { id: number }[] }): number[] => body.entries.map((e) => e.id);

beforeAll(async () => {
  [customer, officer, supervisor, admin] = await Promise.all([
    signIn(EMAILS.customer),
    signIn(EMAILS.officer),
    signIn(EMAILS.supervisor),
    signIn(EMAILS.admin),
  ]);
});

describe('audit viewer: who may read it', () => {
  it('refuses people who are not signed in, customers and officers', async () => {
    expect((await request(app).get('/api/audit')).status).toBe(401);
    expect((await customer.agent.get('/api/audit')).status).toBe(403);
    expect((await officer.agent.get('/api/audit')).status).toBe(403);
  });

  it('lets a supervisor read it, newest first', async () => {
    const latest = await prisma.auditLog.findFirstOrThrow({
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    const res = await supervisor.agent.get('/api/audit');
    const list = ids(res.body);
    expect(res.status).toBe(200);
    expect(list[0]).toBe(latest.id);
    expect(list.every((id, i) => i === 0 || (list[i - 1] ?? 0) > id)).toBe(true);
  });

  it('lets an administrator read it', async () => {
    expect((await admin.agent.get('/api/audit')).status).toBe(200);
  });
});

describe('audit viewer: filters and paging', () => {
  it('filters by action', async () => {
    const res = await supervisor.agent.get('/api/audit?action=STATUS_CHANGED&limit=100');
    const entries = res.body.entries as { action: string }[];
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => e.action === 'STATUS_CHANGED')).toBe(true);
  });

  it('pages without overlap', async () => {
    const first = await supervisor.agent.get('/api/audit?limit=5');
    const second = await supervisor.agent.get(`/api/audit?limit=5&cursor=${first.body.nextCursor}`);
    const firstIds = ids(first.body);
    expect(firstIds).toHaveLength(5);
    expect(ids(second.body).every((id) => id < Math.min(...firstIds))).toBe(true);
  });

  it('returns nothing for a date range in the far future', async () => {
    const res = await supervisor.agent.get('/api/audit?from=2099-01-01');
    expect(res.status).toBe(200);
    expect(res.body.entries).toHaveLength(0);
  });

  it('refuses an unknown action and an oversized page', async () => {
    expect((await supervisor.agent.get('/api/audit?action=DELETE_EVERYTHING')).status).toBe(400);
    expect((await supervisor.agent.get('/api/audit?limit=1000')).status).toBe(400);
  });

  it('never contains passwords, hashes or tokens', async () => {
    const res = await supervisor.agent.get('/api/audit?limit=100');
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash|csrf|ct_session/i);
  });
});

describe('audit log: tamper resistance', () => {
  it('cannot be edited or deleted, even by the application itself', async () => {
    const target = await prisma.auditLog.findFirstOrThrow({ select: { id: true } });
    await expect(
      prisma.auditLog.updateMany({ where: { id: target.id }, data: { detail: 'tampered' } }),
    ).rejects.toThrow();
    await expect(prisma.auditLog.deleteMany({ where: { id: target.id } })).rejects.toThrow();
  });
});
