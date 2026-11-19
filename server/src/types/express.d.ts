/**
 * ============================================================
 * FILE: server/src/types/express.d.ts
 * PURPOSE: Tells TypeScript that a request can carry "auth" (who is logged in).
 * USED BY: the compiler only. It produces no runtime code.
 * HOW IT WORKS (plain English): adds one optional property to Express's Request type.
 * RELATED REQUIREMENT: Section 9 (strict TypeScript)
 * ============================================================
 */

import type { AuthContext } from '../auth/sessions';

declare global {
  namespace Express {
    interface Request {
      /** Set by loadSession when the request has a valid session cookie. */
      auth?: AuthContext;
    }
  }
}
