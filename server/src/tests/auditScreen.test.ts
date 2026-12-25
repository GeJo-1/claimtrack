/**
 * ============================================================
 * FILE: server/src/tests/auditScreen.test.ts
 * PURPOSE: Proves the audit filters, the audit CSV export and the claims register export behave and stay private.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): signs in as a claims officer (so a fresh sign-in entry exists), a
 *   supervisor and an administrator, then checks: the person filter finds entries by part of a name,
 *   ignoring capitals; the claim-reference filter matches part of a reference; the audit export is a CSV
 *   file with the agreed columns, obeys the same filters and leaves out raw before/after values; the claims
 *   register export is a CSV file with no customer contact details; and in every case officers get 403 and
 *   signed-out callers get 401. Checks look at shape, not fixed counts, because other test files share the
 *   same database.
 * RELATED REQUIREMENT: Section 5.4 (audit viewer filters); Section 5.5 (exports); Section 9 (tests)
 * ============================================================
 */

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, EMAILS, signIn } from './helpers';

/** The file starts with a byte-order mark (checked in csv.test.ts); the HTTP library may or may not keep it, so it is stripped before comparing. */
const withoutBom = (text: string): string => text.replace(/^\uFEFF/, '');

describe('audit filters', () => {
  it('finds entries by part of the person name, ignoring capitals', async () => {
    await signIn(EMAILS.officer); // makes sure a sign-in entry for this person exists
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/audit?actor=ASANTE&limit=100');
    expect(res.status).toBe(200);

    const entries = res.body.entries as { actorLabel: string | null }[];
    expect(entries.length).toBeGreaterThan(0);
    expect(
      entries.every((entry) => (entry.actorLabel ?? '').toLowerCase().includes('asante')),
    ).toBe(true);
  });

  it('matches part of a claim reference', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const all = await supervisor.agent.get('/api/audit?limit=100');
    const sample = (all.body.entries as { claimReference: string | null }[]).find(
      (entry) => entry.claimReference,
    );
    if (!sample?.claimReference) return; // no claim entries yet: nothing to match
    const part = sample.claimReference.slice(-6);

    const res = await supervisor.agent.get(
      `/api/audit?claimReference=${encodeURIComponent(part)}&limit=100`,
    );
    const refs = (res.body.entries as { claimReference: string | null }[]).map(
      (entry) => entry.claimReference,
    );
    expect(refs).toContain(sample.claimReference);
    expect(refs.every((ref) => (ref ?? '').toLowerCase().includes(part.toLowerCase()))).toBe(true);
  });
});

describe('GET /api/audit/export', () => {
  it('is for supervisors and administrators only', async () => {
    expect((await request(app).get('/api/audit/export')).status).toBe(401);
    const officer = await signIn(EMAILS.officer);
    expect((await officer.agent.get('/api/audit/export')).status).toBe(403);
    const admin = await signIn(EMAILS.admin);
    expect((await admin.agent.get('/api/audit/export')).status).toBe(200);
  });

  it('returns a CSV file with the agreed columns and no raw before/after values', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/audit/export');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="claimtrack-audit-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(['true', 'false']).toContain(res.headers['x-export-truncated']);

    const text = withoutBom(res.text);
    expect(text.startsWith('Time (UTC),Action,Who,Role,Claim,Detail\r\n')).toBe(true);
    expect(text).not.toMatch(/beforeValue|afterValue|passwordHash/);
  });

  it('obeys the same filters as the screen', async () => {
    await signIn(EMAILS.officer);
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/audit/export?action=LOGIN_SUCCESS&actor=asante');
    expect(res.status).toBe(200);

    const lines = withoutBom(res.text).trim().split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines.slice(1)) {
      expect(line).toContain('Signed in');
      expect(line.toLowerCase()).toContain('asante');
    }
  });

  it('refuses a filter that does not exist', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    expect((await supervisor.agent.get('/api/audit/export?action=DELETE_EVERYTHING')).status).toBe(
      400,
    );
  });
});

describe('GET /api/staff/reports/claims.csv', () => {
  it('is for supervisors and administrators only', async () => {
    expect((await request(app).get('/api/staff/reports/claims.csv')).status).toBe(401);
    const officer = await signIn(EMAILS.officer);
    expect((await officer.agent.get('/api/staff/reports/claims.csv')).status).toBe(403);
    const admin = await signIn(EMAILS.admin);
    expect((await admin.agent.get('/api/staff/reports/claims.csv')).status).toBe(200);
  });

  it('returns one row per submitted claim with no customer contact details', async () => {
    const supervisor = await signIn(EMAILS.supervisor);
    const res = await supervisor.agent.get('/api/staff/reports/claims.csv');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="claimtrack-claims-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const text = withoutBom(res.text);
    expect(
      text.startsWith('Reference,Claim type,Status,Priority,Submitted,Days since submission,'),
    ).toBe(true);

    const lines = text.trim().split('\r\n');
    expect(lines.length).toBeGreaterThan(1); // the demo data has submitted claims
    expect(text).not.toMatch(/@|\+233|passwordHash/);
  });
});
