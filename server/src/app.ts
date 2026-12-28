/**
 * ============================================================
 * FILE: server/src/app.ts
 * PURPOSE: Builds the Express application: security headers, JSON reading, routes, errors.
 * USED BY: server/src/index.ts (and later the Supertest API tests).
 * HOW IT WORKS (plain English): 1) Helmet adds protective HTTP headers
 *   2) express.json reads JSON bodies, capped at 1 MB 3) a /api/health route
 *   lets us check the API is alive 4) unknown routes and crashes return a safe
 *   JSON message, never a stack trace.
 * RELATED REQUIREMENT: Section 8: Helmet headers; no raw errors shown
 * 6) rate limiters slow down floods and password-guessing
 * 7) /api/auth handles login, logout and "who am I"
 * 8) /api/staff is the officers' and supervisors' work queue and claim workspace
 * 9) /api/users is the administrator's user management
 * ============================================================
 */

import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import { ROLES } from '@claimtrack/shared';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestId } from './middleware/requestId';
import cookieParser from 'cookie-parser';
import { loadSession } from './middleware/session';
import { csrfProtection } from './middleware/csrf';
import { apiLimiter, loginLimiter, registerLimiter } from './middleware/rateLimit';
import { authRouter } from './routes/auth';
import { claimsRouter } from './routes/claims';
import { auditRouter } from './routes/audit';
import { claimTypesRouter } from './routes/claimTypes';
import { customerClaimsRouter } from './routes/customerClaims';
import { documentsRouter } from './routes/documents';
import { notificationsRouter } from './routes/notifications';
import { staffRouter } from './routes/staff';
import { usersRouter } from './routes/users';
import { claimTypeSettingsRouter } from './routes/claimTypeSettings';
import { settingsRouter } from './routes/settings';
// ------------------------------------------------------------
// SECTION 1: Create the app
// What it does: assembles the middleware and routes in order.
// Why: building it in a function (not at import time) lets tests create fresh copies.
// ------------------------------------------------------------

/** Returns a configured Express app. It does not start listening. */
export function createApp(): express.Express {
  const app = express();

  app.use(helmet());
  app.use(requestId);
  // Rate limits (see middleware/rateLimit.ts). They run first, before any real work is done.
  app.use('/api', apiLimiter);
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/auth/register', registerLimiter);
  app.use(express.json({ limit: '1mb' }));

  //who is calling? (runs before every route) ---
  app.use(cookieParser());
  app.use('/api', (_req, res, next) => {
    // Personal data must never be stored by the browser or a proxy cache.
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(loadSession);
  app.use('/api', csrfProtection); // blocks forged requests (see middleware/csrf.ts)
  app.use('/api/auth', authRouter);
  app.use('/api/claims', claimsRouter);
  app.use('/api/claims', customerClaimsRouter);
  app.use('/api/claims', documentsRouter);
  app.use('/api/claim-types', claimTypesRouter);
  app.use('/api/audit', auditRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/claim-type-settings', claimTypeSettingsRouter);
  app.use('/api/settings', settingsRouter);

  // Health check: confirms the API is running. Contains no private data.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'claimtrack-api',
      time: new Date().toISOString(),
      roles: ROLES,
    });
  });

  // Any other /api address does not exist: sends the standard JSON 404
  app.use('/api', notFoundHandler);

  // Last-resort error handler (registered LAST): turns every problem into the standard
  // JSON error and logs real bugs privately with the request ID. See middleware/errorHandler.ts.
  app.use(errorHandler);

  return app;
}
