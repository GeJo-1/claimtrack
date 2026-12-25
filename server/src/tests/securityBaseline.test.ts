/**
 * ============================================================
 * FILE: server/src/tests/securityBaseline.test.ts
 * PURPOSE: Proves the running server really behaves securely: headers, cookies, forged requests, junk input, other people's claims.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): where routeGuards.test.ts reads the code, this test calls the real server
 *   and looks at what comes back. It checks: 1) the protective headers are sent and the server does not
 *   announce what it is built with 2) private data is never cached 3) the session cookie cannot be read by
 *   page scripts and is not sent from other sites 4) a signed-in request that changes data is refused without
 *   the secret token, with a token from somebody else's session, or from a foreign website 5) broken, huge
 *   or forged input gets a calm JSON message, never a stack trace 6) a customer cannot open another
 *   customer's claim or its documents.
 * RELATED REQUIREMENT: Section 5.1 (headers, cookies, CSRF, no stack traces); Section 5.2 (own claims only); Goal 4 (data protection)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  app,
  DEMO_PASSWORD,
  EMAILS,
  errorCode,
  prisma,
  sessionCookieLine,
  signIn,
  type Session,
} from './helpers';

/** True when text looks like it leaks internals: a file path, a line number, or a stack frame. */
const LEAKS = /node_modules|\.tsx?:\d+|\n\s+at \S+/;

let customer: Session;
let officer: Session;

beforeAll(async () => {
  customer = await signIn(EMAILS.customer);
  officer = await signIn(EMAILS.officer);
});

// ------------------------------------------------------------
// SECTION 1: Headers
// ------------------------------------------------------------
describe('protective headers', () => {
  it('sends the Helmet headers and hides what the server is built with', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeTruthy();
    expect(res.headers['referrer-policy']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('forbids caching of API replies, including private ones and errors', async () => {
    const health = await request(app).get('/api/health');
    const staff = await officer.agent.get('/api/staff/claims');
    const missing = await request(app).get('/api/this-address-does-not-exist');

    expect(health.headers['cache-control']).toContain('no-store');
    expect(staff.status).toBe(200);
    expect(staff.headers['cache-control']).toContain('no-store');
    expect(missing.headers['cache-control']).toContain('no-store');
  });
});

// ------------------------------------------------------------
// SECTION 2: The session cookie and the login reply
// ------------------------------------------------------------
describe('the session cookie', () => {
  it('cannot be read by page scripts and is not sent from other sites', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAILS.customer, password: DEMO_PASSWORD });
    expect(res.status).toBe(200);

    const line = sessionCookieLine(res);
    expect(line).not.toBe('');
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=(Lax|Strict)/i);
    expect(line).toMatch(/Path=\//i);
  });

  it('never puts password hashes in the login reply', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAILS.customer, password: DEMO_PASSWORD });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/i);
  });

  it('treats a made-up or oversized ticket as "not signed in"', async () => {
    const made = await request(app)
      .get('/api/staff/claims')
      .set('Cookie', 'ct_session=this-is-not-a-real-ticket');
    const huge = await request(app)
      .get('/api/staff/claims')
      .set('Cookie', `ct_session=${'a'.repeat(5000)}`);

    expect(made.status).toBe(401);
    expect(huge.status).toBe(401);
  });
});

// ------------------------------------------------------------
// SECTION 3: Forged requests (CSRF)
// ------------------------------------------------------------
describe('forged requests are refused', () => {
  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'refuses a signed-in %s with no secret token',
    async (method) => {
      const res = await customer.agent[method]('/api/claims');
      expect(res.status).toBe(403);
      expect(errorCode(res.body)).toBe('CSRF_FAILED');
    },
  );

  it('refuses a token that belongs to somebody else’s session', async () => {
    const res = await customer.agent
      .post('/api/claims')
      .set(CSRF_HEADER_NAME, officer.csrfToken)
      .send({});
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });

  it('refuses a request that says it came from another website, even with the right token', async () => {
    const res = await customer.agent
      .post('/api/claims')
      .set('Origin', 'https://evil.example')
      .set(CSRF_HEADER_NAME, customer.csrfToken)
      .send({});
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });

  it('lets a request with the right token get past the forgery check', async () => {
    const res = await customer.agent
      .post('/api/claims')
      .set(CSRF_HEADER_NAME, customer.csrfToken)
      .send({});
    expect(errorCode(res.body)).not.toBe('CSRF_FAILED');
  });
});

// ------------------------------------------------------------
// SECTION 4: Junk input gets a calm answer
// ------------------------------------------------------------
describe('broken input never shows internals', () => {
  it('answers broken JSON with a friendly 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": broken');
    expect(res.status).toBe(400);
    expect(errorCode(res.body)).toBe('INVALID_JSON');
    expect(res.text).not.toMatch(LEAKS);
  });

  it('refuses a body over 1 MB', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: EMAILS.customer, password: 'x'.repeat(1_100_000) });
    expect(res.status).toBe(413);
    expect(errorCode(res.body)).toBe('PAYLOAD_TOO_LARGE');
  });

  it('answers an unknown address with the standard JSON 404', async () => {
    const res = await request(app).get('/api/this-address-does-not-exist');
    expect(res.status).toBe(404);
    expect(errorCode(res.body)).toBe('NOT_FOUND');
    expect(res.text).not.toMatch(LEAKS);
  });

  it('answers a refusal with a message, not a stack trace', async () => {
    const res = await customer.agent.get('/api/staff/claims');
    expect(res.status).toBe(403);
    expect(res.text).not.toMatch(LEAKS);
  });
});

// ------------------------------------------------------------
// SECTION 5: Other people's claims
// ------------------------------------------------------------
describe('a customer cannot reach another customer’s claim', () => {
  it('is refused (or told it does not exist) for the claim and its documents', async () => {
    const me = await prisma.user.findUnique({ where: { email: EMAILS.customer } });
    expect(me).not.toBeNull();
    const theirs = await prisma.claim.findFirst({
      where: { customerId: { not: me?.id ?? '' }, status: { not: 'DRAFT' } },
      select: { id: true },
    });
    expect(theirs, 'the seed should contain claims of other customers').not.toBeNull();

    const claim = await customer.agent.get(`/api/claims/${theirs?.id}`);
    const documents = await customer.agent.get(`/api/claims/${theirs?.id}/documents`);

    expect([403, 404]).toContain(claim.status);
    expect([403, 404]).toContain(documents.status);
  });
});
