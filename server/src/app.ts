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
 * ============================================================
 */

import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ROLES } from '@claimtrack/shared';

// ------------------------------------------------------------
// SECTION 1: Create the app
// What it does: assembles the middleware and routes in order.
// Why: building it in a function (not at import time) lets tests create fresh copies.
// ------------------------------------------------------------

/** Returns a configured Express app. It does not start listening. */
export function createApp(): express.Express {
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));

  // Health check: confirms the API is running. Contains no private data.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'claimtrack-api',
      time: new Date().toISOString(),
      roles: ROLES,
    });
  });

  // Any other /api address does not exist
  app.use('/api', (_req: Request, res: Response) => {
    res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: 'That API address does not exist.' } });
  });

  // Last-resort error handler: logs only a short message, tells the user nothing technical.
  // Express recognises error handlers by their four parameters, so "next" must stay.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', error instanceof Error ? error.message : 'unknown');
    res
      .status(500)
      .json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side.' } });
  });

  return app;
}
