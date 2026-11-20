/**
 * ============================================================
 * FILE: server/src/tests/documents.test.ts
 * PURPOSE: Proves the document rules: only real PDF/JPG/PNG files, size and count limits,
 *   private storage, and who may upload and download.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): first it checks the file-type detector directly. Then a new
 *   customer starts a claim and uploads real files and fake ones (a "program" renamed to .jpg, a
 *   PDF renamed to .png, an oversized file). Finally it checks who can list and download: the
 *   owner, an officer (only after submission), another customer (never), and no one signed out.
 * RELATED REQUIREMENT: Section 5.1 (secure upload); Section 5.2 (ownership); Section 9 (tests)
 * ============================================================
 */

import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { CSRF_HEADER_NAME, MAX_DOCUMENTS_PER_CLAIM, MAX_UPLOAD_BYTES } from '@claimtrack/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanFileName, detectDocumentKind } from '../documents/fileType';
import { storedFilePath } from '../documents/storage';
import { app, DEMO_PASSWORD, EMAILS, errorCode, prisma, signIn, type Session } from './helpers';

// ---------- Sample files (all synthetic) ----------
const pdf = (note = ''): Buffer =>
  Buffer.from(`%PDF-1.4\n% ClaimTrack test document ${note}\n%%EOF\n`);
const png = (): Buffer =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('test-image'),
  ]);
const jpeg = (): Buffer =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('test-image')]);
const pretendProgram = Buffer.from('MZ pretend this is a Windows program, not a picture');

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const TICKS = { acceptPrivacyNotice: true, confirmTruthful: true };

let owner: Session;
let other: Session;
let officer: Session;
let draftId = '';
let capClaimDocId = '';
let firstDocId = '';
let reference = '';

// ---------- Small helpers ----------
const post = (s: Session, url: string, body: object = {}) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const put = (s: Session, url: string, body: object = {}) =>
  s.agent.put(url).set(CSRF_HEADER_NAME, s.csrfToken).send(body);
const fieldErrors = (body: unknown): Record<string, string[]> =>
  (body as { error?: { fieldErrors?: Record<string, string[]> } }).error?.fieldErrors ?? {};

const upload = (
  s: Session,
  claimId: string,
  file: Buffer,
  name: string,
  fields: Record<string, string> = {},
) => {
  let req = s.agent.post(`/api/claims/${claimId}/documents`).set(CSRF_HEADER_NAME, s.csrfToken);
  for (const [key, value] of Object.entries(fields)) req = req.field(key, value);
  return req.attach('file', file, { filename: name });
};

const download = (s: Session, url: string) =>
  s.agent
    .get(url)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });

const documentCount = (claimId: string) => prisma.claimDocument.count({ where: { claimId } });

beforeAll(async () => {
  // A brand new customer, so this test never disturbs the seeded demo customers.
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Akua',
    lastName: 'Mensimah',
    email: `documents.${Date.now()}@claimtrack.demo`,
    phone: '024 555 0102',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201)
    throw new Error(`Could not register the test customer (status ${res.status}).`);
  owner = { agent, csrfToken: res.body.csrfToken as string };
  [other, officer] = await Promise.all([signIn(EMAILS.customer), signIn(EMAILS.officer)]);

  // A complete motor claim, still a draft.
  const created = await post(owner, '/api/claims', { claimType: 'MOTOR_OWN_DAMAGE' });
  draftId = created.body.claim.id as string;
  await put(owner, `/api/claims/${draftId}/incident`, {
    policyNumber: 'MTR-77001',
    incidentDate: yesterday,
    incidentLocation: 'Tema, Accra',
  });
  await put(owner, `/api/claims/${draftId}/details`, {
    incidentDescription: 'A motorbike clipped the left side of my car while I was parked.',
    estimatedLossGhs: 1800,
    vehicleRegistration: 'GT 1234-24',
  });
});

afterAll(async () => {
  // The database is rebuilt on every run, but the files are real: remove the ones this test created.
  const files = await prisma.claimDocument.findMany({
    where: { originalName: { startsWith: 'test-' } },
    select: { storedName: true },
  });
  await Promise.all(files.map((f) => rm(storedFilePath(f.storedName), { force: true })));
});

// ============================================================
describe('looking inside files (no database needed)', () => {
  it('recognises real PDF, JPEG and PNG files by their first bytes', () => {
    expect(detectDocumentKind(pdf())).toBe('pdf');
    expect(detectDocumentKind(jpeg())).toBe('jpeg');
    expect(detectDocumentKind(png())).toBe('png');
  });

  it('rejects programs, plain text and empty files', () => {
    expect(detectDocumentKind(pretendProgram)).toBeNull();
    expect(detectDocumentKind(Buffer.from('just some text'))).toBeNull();
    expect(detectDocumentKind(Buffer.alloc(0))).toBeNull();
  });

  it('tidies file names: no folders, a fallback, and a length limit', () => {
    expect(cleanFileName('../../evil.pdf')).toBe('evil.pdf');
    expect(cleanFileName('C:\\Users\\me\\scan.png')).toBe('scan.png');
    expect(cleanFileName('')).toBe('document');
    expect(cleanFileName(`${'a'.repeat(300)}.pdf`)).toHaveLength(120);
  });
});

// ============================================================
describe('uploading', () => {
  it('needs a signed-in customer', async () => {
    expect((await request(app).post(`/api/claims/${draftId}/documents`)).status).toBe(401);
    expect((await upload(officer, draftId, pdf(), 'test-officer.pdf')).status).toBe(403);
  });

  it('stores a real PDF privately, with a fingerprint, a timeline entry and an audit entry', async () => {
    const file = pdf('police report');
    const res = await upload(owner, draftId, file, 'test-police-report.pdf');
    expect(res.status).toBe(201);
    firstDocId = res.body.document.id as string;
    expect(res.body.document.mimeType).toBe('application/pdf');

    const row = await prisma.claimDocument.findUniqueOrThrow({ where: { id: firstDocId } });
    expect(row.originalName).toBe('test-police-report.pdf');
    expect(row.storedName).toMatch(/^[a-f0-9]{32}\.pdf$/); // random: the customer's name is only a label
    expect(row.checksumSha256).toBe(createHash('sha256').update(file).digest('hex'));
    expect(row.sizeBytes).toBe(file.length);
    expect((await readFile(storedFilePath(row.storedName))).equals(file)).toBe(true);

    expect(
      await prisma.claimEvent.count({ where: { claimId: draftId, type: 'DOCUMENT_ADDED' } }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'DOCUMENT_UPLOADED', claimId: draftId } }),
    ).toBe(1);
  });

  it('accepts a JPEG photo and a PNG image', async () => {
    expect((await upload(owner, draftId, jpeg(), 'test-damage.jpg')).status).toBe(201);
    expect((await upload(owner, draftId, png(), 'test-damage-2.png')).status).toBe(201);
  });

  it('refuses a program renamed to .jpg, and stores nothing', async () => {
    const before = await documentCount(draftId);
    const res = await upload(owner, draftId, pretendProgram, 'test-holiday.jpg');
    expect(res.status).toBe(400);
    expect(fieldErrors(res.body).file).toBeTruthy();
    expect(await documentCount(draftId)).toBe(before);
  });

  it('refuses text renamed to .pdf, and a PDF renamed to .png', async () => {
    expect(
      (await upload(owner, draftId, Buffer.from('not a pdf at all'), 'test-fake.pdf')).status,
    ).toBe(400);
    const mismatch = await upload(owner, draftId, pdf(), 'test-photo.png');
    expect(mismatch.status).toBe(400);
    expect(fieldErrors(mismatch.body).file?.[0]).toContain('PDF');
  });

  it('refuses a file over 5 MB', async () => {
    const huge = Buffer.concat([pdf(), Buffer.alloc(MAX_UPLOAD_BYTES)]);
    const res = await upload(owner, draftId, huge, 'test-huge.pdf');
    expect(res.status).toBe(413);
    expect(errorCode(res.body)).toBe('PAYLOAD_TOO_LARGE');
  });

  it('refuses a missing file and a file sent under the wrong field name', async () => {
    const none = await post(owner, `/api/claims/${draftId}/documents`, {});
    expect(none.status).toBe(400);
    const wrongField = await owner.agent
      .post(`/api/claims/${draftId}/documents`)
      .set(CSRF_HEADER_NAME, owner.csrfToken)
      .attach('photo', pdf(), { filename: 'test-wrong.pdf' });
    expect(wrongField.status).toBe(400);
  });

  it('links a file to a checklist item of the right claim type, and refuses one from another type', async () => {
    const types = (await request(app).get('/api/claim-types')).body.claimTypes as {
      code: string;
      requiredDocuments: { id: string }[];
    }[];
    const motor = types.find((t) => t.code === 'MOTOR_OWN_DAMAGE')!.requiredDocuments[0]!.id;
    const fire = types.find((t) => t.code === 'FIRE_PROPERTY')!.requiredDocuments[0]!.id;

    const good = await upload(owner, draftId, pdf('checklist'), 'test-checklist.pdf', {
      requiredDocumentId: motor,
    });
    expect(good.status).toBe(201);
    expect(good.body.document.requiredDocumentId).toBe(motor);

    const bad = await upload(owner, draftId, pdf('wrong'), 'test-wrong-list.pdf', {
      requiredDocumentId: fire,
    });
    expect(bad.status).toBe(400);
    expect(fieldErrors(bad.body).requiredDocumentId).toBeTruthy();
  });

  it(`stops at ${MAX_DOCUMENTS_PER_CLAIM} documents per claim`, async () => {
    const created = await post(owner, '/api/claims', { claimType: 'FIRE_PROPERTY' });
    const capId = created.body.claim.id as string;
    for (let i = 0; i < MAX_DOCUMENTS_PER_CLAIM; i++) {
      const res = await upload(owner, capId, pdf(`file ${i}`), `test-cap-${i}.pdf`);
      expect(res.status).toBe(201);
      if (i === 0) capClaimDocId = res.body.document.id as string;
    }
    expect((await upload(owner, capId, pdf('one too many'), 'test-cap-extra.pdf')).status).toBe(
      409,
    );
  });

  it("will not take files for someone else's claim, and audits the attempt", async () => {
    const res = await upload(other, draftId, pdf(), 'test-intruder.pdf');
    expect(res.status).toBe(404);
    expect(
      await prisma.auditLog.count({ where: { action: 'PERMISSION_DENIED', claimId: draftId } }),
    ).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================
describe('listing and downloading', () => {
  it('lets the owner list documents, without exposing storage names or checksums', async () => {
    const res = await owner.agent.get(`/api/claims/${draftId}/documents`);
    expect(res.status).toBe(200);
    expect((res.body.documents as unknown[]).length).toBe(await documentCount(draftId));
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('storedName');
    expect(text).not.toContain('checksum');
  });

  it("keeps a draft's documents from staff and other customers", async () => {
    const url = `/api/claims/${draftId}/documents`;
    expect((await request(app).get(url)).status).toBe(401);
    expect((await officer.agent.get(url)).status).toBe(404); // staff do not see drafts
    expect((await other.agent.get(url)).status).toBe(404);
    expect((await officer.agent.get(`${url}/${firstDocId}/download`)).status).toBe(404);
    expect((await other.agent.get(`${url}/${firstDocId}/download`)).status).toBe(404);
  });

  it('lets the owner download their own file', async () => {
    const res = await download(owner, `/api/claims/${draftId}/documents/${firstDocId}/download`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect((res.body as Buffer).toString()).toContain('police report');
  });

  it('refuses a document id that belongs to a different claim', async () => {
    expect(
      (await owner.agent.get(`/api/claims/${draftId}/documents/${capClaimDocId}/download`)).status,
    ).toBe(404);
  });

  it('locks uploads once the claim is submitted, and then lets an officer download', async () => {
    const submitted = await post(owner, `/api/claims/${draftId}/submit`, TICKS);
    expect(submitted.status).toBe(200);
    reference = submitted.body.claim.reference as string;

    expect((await upload(owner, draftId, pdf('late'), 'test-late.pdf')).status).toBe(409);

    const res = await download(officer, `/api/claims/${draftId}/documents/${firstDocId}/download`);
    expect(res.status).toBe(200);
    expect((res.body as Buffer).toString()).toContain('police report');

    const logged = await prisma.auditLog.count({
      where: { action: 'DOCUMENT_DOWNLOADED', claimId: draftId, claimReference: reference },
    });
    expect(logged).toBeGreaterThanOrEqual(1);
  });

  it('still keeps the submitted claim documents from other customers', async () => {
    expect((await other.agent.get(`/api/claims/${draftId}/documents`)).status).toBe(404);
  });
});
