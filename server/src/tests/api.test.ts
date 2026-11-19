/**
 * ============================================================
 * FILE: server/src/tests/api.test.ts
 * PURPOSE: Tests the API's basics: health check, standard errors, request IDs.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): each test sends one request and checks the answer.
 * RELATED REQUIREMENT: Section 5.1 (secure error handling); Section 9 (tests)
 * ============================================================
 */

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, errorCode } from './helpers';

describe('API basics', () => {
  it('answers the health check and tags the reply with a request ID', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('answers an unknown route with the standard JSON error and the same request ID', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(errorCode(res.body)).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('answers broken JSON with a friendly 400, not a crash', async () => {
    const res = await request(app)
      .post('/api/nope')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(errorCode(res.body)).toBe('INVALID_JSON');
  });

  it('sends security headers and forbids caching of API replies', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeTruthy();
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
