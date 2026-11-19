/**
 * ============================================================
 * FILE: shared/src/http.ts
 * PURPOSE: Small HTTP constants that the server and the website must agree on.
 * USED BY: the CSRF middleware (server) and, later, the API client (website).
 * HOW IT WORKS (plain English): the website sends the secret CSRF token in this header
 *   on every action that changes data; the server looks for it under the same name.
 * RELATED REQUIREMENT: Section 5.1 (CSRF protection)
 * ============================================================
 */

// ------------------------------------------------------------
// SECTION 1: Header names
// ------------------------------------------------------------
export const CSRF_HEADER_NAME = 'X-CSRF-Token';
