/**
 * ============================================================
 * FILE: server/src/tests/csrf.test.ts
 * PURPOSE: Tests CSRF protection: forged requests are blocked, honest ones pass.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): POSTs to /api/health on purpose: that route does not exist, so a
 *   request that got past the CSRF check shows up as 404 and a blocked one as 403 CSRF_FAILED.
 * RELATED REQUIREMENT: Section 5.1 (CSRF protection)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { env } from '../config/env';
import { app, EMAILS, errorCode, signIn, type Session } from './helpers';

const EVIL = 'https://evil.example';
let session: Session;

beforeAll(async () => {
  session = await signIn(EMAILS.customer);
});

describe('CSRF protection', () => {
  it('blocks a signed-in change with no token', async () => {
    const res = await session.agent.post('/api/health');
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });

  it('blocks a signed-in change with a wrong token', async () => {
    const res = await session.agent.post('/api/health').set(CSRF_HEADER_NAME, 'wrong');
    expect(res.status).toBe(403);
  });

  it('lets a signed-in change with the right token through', async () => {
    const res = await session.agent.post('/api/health').set(CSRF_HEADER_NAME, session.csrfToken);
    expect(res.status).toBe(404); // passed the check; the route simply does not exist
  });

  it('blocks the right token when it comes from another website', async () => {
    const res = await session.agent
      .post('/api/health')
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .set('Origin', EVIL);
    expect(res.status).toBe(403);
  });

  it('allows the right token from our own website', async () => {
    const res = await session.agent
      .post('/api/health')
      .set(CSRF_HEADER_NAME, session.csrfToken)
      .set('Origin', env.CLIENT_ORIGIN);
    expect(res.status).toBe(404);
  });

  it('lets a request with no session through (like the login page) unless it comes from another website', async () => {
    expect((await request(app).post('/api/health')).status).toBe(404);
    expect((await request(app).post('/api/health').set('Origin', EVIL)).status).toBe(403);
  });

  it('never asks for a token when only reading data', async () => {
    expect((await session.agent.get('/api/health')).status).toBe(200);
  });
});
