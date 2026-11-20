/**
 * ============================================================
 * FILE: client/src/lib/api.ts
 * PURPOSE: The ONE place where the website talks to the server.
 * USED BY: sign-in state, pages and (later) the claim wizard.
 * HOW IT WORKS (plain English): 1) every call goes to "/api/..." with the session cookie
 *   2) any call that CHANGES something (POST, PUT, DELETE) automatically carries the CSRF token
 *   the server gave us at sign-in 3) if the server refuses, the answer is turned into an
 *   ApiError with a plain message and per-field messages the forms can show 4) if the server
 *   cannot be reached, the message says so kindly 5) if a signed-in person's session has
 *   ended (a 401), the app is told so it can send them back to the sign-in page.
 * RELATED REQUIREMENT: Section 5.1 (CSRF protection, error handling); Goal 2 (accessibility)
 * ============================================================
 */

import { CSRF_HEADER_NAME, type FieldErrors } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: The error type
// ------------------------------------------------------------
const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_MESSAGE =
  'We could not reach the server. Please check your connection and try again.';

/** An error answer from the server (or a failure to reach it). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: FieldErrors;
  readonly requestId: string | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: FieldErrors = {},
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.requestId = requestId;
  }
}

/** Takes anything that was thrown; returns a message that is safe to show to a person. */
export function messageFor(error: unknown): string {
  return error instanceof ApiError ? error.message : GENERIC_MESSAGE;
}

// ------------------------------------------------------------
// SECTION 2: Session memory (kept in memory only, never in browser storage)
// ------------------------------------------------------------
let csrfToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

/** Called by the sign-in state when someone signs in (token) or out (null). */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

/** Called by the sign-in state so it hears about a session that ended. */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

// ------------------------------------------------------------
// SECTION 3: Making a request
// ------------------------------------------------------------
async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined; // not JSON (for example a gateway error page)
  }
}

function toApiError(status: number, payload: unknown): ApiError {
  const error = (
    payload as {
      error?: { code?: unknown; message?: unknown; fieldErrors?: unknown; requestId?: unknown };
    } | null
  )?.error;
  if (error && typeof error.code === 'string' && typeof error.message === 'string') {
    const fieldErrors = (error.fieldErrors ?? {}) as FieldErrors;
    return new ApiError(
      status,
      error.code,
      error.message,
      fieldErrors,
      typeof error.requestId === 'string' ? error.requestId : undefined,
    );
  }
  return new ApiError(status, 'UNKNOWN', GENERIC_MESSAGE);
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const init: RequestInit = { method, headers, credentials: 'same-origin' };

  if (body instanceof FormData) {
    init.body = body; // the browser sets the multipart header itself
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  if (method !== 'GET' && method !== 'HEAD' && csrfToken) headers[CSRF_HEADER_NAME] = csrfToken;
  if (signal) init.signal = signal;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (signal?.aborted) throw error; // the page moved on; callers ignore this
    throw new ApiError(0, 'NETWORK', NETWORK_MESSAGE);
  }

  const payload = await readJson(response);
  if (response.ok) return payload as T;

  const apiError = toApiError(response.status, payload);
  // A 401 while we believed we were signed in means the session ended (timed out or revoked).
  if (response.status === 401 && csrfToken !== null) onSessionExpired?.();
  throw apiError;
}

// ------------------------------------------------------------
// SECTION 4: The friendly interface
// What it does: api.get("/claims"), api.post("/claims", { ... }), and so on.
// ------------------------------------------------------------
export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, undefined, signal),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>('POST', path, body, signal),
  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>('PUT', path, body, signal),
  del: <T>(path: string, signal?: AbortSignal) => request<T>('DELETE', path, undefined, signal),
};
