/**
 * ============================================================
 * FILE: server/src/tests/rateLimit.test.ts
 * PURPOSE: Tests that a flood of failed sign-ins is stopped.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): sends 10 failed sign-ins (allowed), then an 11th, which must be
 *   refused with 429 and a Retry-After header. Kept in its own file so the counter starts at zero.
 * RELATED REQUIREMENT: Section 5.1 (rate limiting)
 * ============================================================
 */

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, errorCode } from './helpers';

describe('rate limiting', () => {
  it('stops the 11th failed sign-in with 429 and a Retry-After header', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/api/auth/login').send({});
      expect(res.status).toBe(400); // refused as invalid, and counted as a failed attempt
    }
    const blocked = await request(app).post('/api/auth/login').send({});
    expect(blocked.status).toBe(429);
    expect(errorCode(blocked.body)).toBe('RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeTruthy();
  });
});
