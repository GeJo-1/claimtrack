/**
 * ============================================================
 * FILE: client/src/lib/api.test.ts
 * PURPOSE: Proves the API client does the safety-critical things correctly.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): replaces the browser's network call with a fake and checks:
 *   the CSRF token is sent on changes but not on reads, error answers become readable errors,
 *   a lost connection gets a kind message, and an ended session is reported only when someone
 *   was signed in.
 * RELATED REQUIREMENT: Section 5.1 (CSRF); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, setCsrfToken, setSessionExpiredHandler } from './api';

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const fetchMock = vi.fn();
const headersOfCall = (index: number): Record<string, string> =>
  ((fetchMock.mock.calls[index]?.[1] as RequestInit).headers ?? {}) as Record<string, string>;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
  setSessionExpiredHandler(null);
});
afterEach(() => vi.unstubAllGlobals());

describe('the API client', () => {
  it('sends the CSRF token on changes but not on reads', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply(200, { ok: true })));
    setCsrfToken('token-123');

    await api.get('/claims');
    await api.post('/claims', { claimType: 'FIRE_PROPERTY' });

    expect(headersOfCall(0)[CSRF_HEADER_NAME]).toBeUndefined();
    expect(headersOfCall(1)[CSRF_HEADER_NAME]).toBe('token-123');
  });

  it('turns the server error shape into an ApiError with field messages', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        reply(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check your answers.',
            fieldErrors: { email: ['Enter a valid email address.'] },
          },
        }),
      ),
    );

    const failure = await api.post('/auth/register', {}).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Please check your answers.',
      fieldErrors: { email: ['Enter a valid email address.'] },
    });
  });

  it('gives a kind message when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.get('/claims')).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('copes with an error page that is not JSON', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })),
    );
    await expect(api.get('/claims')).rejects.toMatchObject({
      status: 502,
      code: 'UNKNOWN',
      message: 'Something went wrong. Please try again.',
    });
  });

  it('returns nothing for a 204 answer', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply(204)));
    await expect(api.del('/claims/abc')).resolves.toBeUndefined();
  });

  it('reports an ended session only when someone was signed in', async () => {
    const ended = vi.fn();
    setSessionExpiredHandler(ended);
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } }),
      ),
    );

    await api.get('/auth/me').catch(() => undefined); // signed out: a 401 is normal
    expect(ended).not.toHaveBeenCalled();

    setCsrfToken('token-123'); // signed in
    await api.get('/claims').catch(() => undefined);
    expect(ended).toHaveBeenCalledTimes(1);
  });
});
