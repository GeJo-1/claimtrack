/**
 * ============================================================
 * FILE: server/src/index.ts
 * PURPOSE: The API's starting point: checks the settings, then starts listening.
 * USED BY: "npm run dev -w server" and "npm start -w server" (also the live site on Render).
 * HOW IT WORKS (plain English): 1) importing env first checks the settings (.env file, or the
 *   host's own settings when live) 2) builds the app 3) when NODE_ENV is "production" (the live
 *   site) it wraps the app so the SAME server also hands out the built website (client/dist),
 *   works out each visitor's real address behind the host's proxy, and trusts that proxy
 *   4) listens on the configured port.
 *   In development nothing extra happens: Vite serves the website and forwards "/api" here.
 * RELATED REQUIREMENT: Section 3: Node.js + Express REST API in TypeScript; deployment for review
 * ============================================================
 */

import { existsSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { env } from '@/config/env';
import { createApp } from '@/app';

// ------------------------------------------------------------
// SECTION 1: The visitor's real address (live site only)
// What it does: reads the address the host's front door (Cloudflare, which sits in front of
//   Render) puts in a header, and copies it into "x-forwarded-for" so the rate limiter counts
//   each visitor separately instead of counting everybody as one proxy.
// Why: without this, ten wrong passwords from ANY mix of visitors could lock sign-in for all.
// Safety: the text must look like an IP address, otherwise it is ignored.
// ------------------------------------------------------------
const IP_TEXT = /^[0-9a-fA-F:.]{3,45}$/;

/** Takes an incoming request; returns the visitor's address if the host supplied one. */
function visitorIp(req: http.IncomingMessage): string | undefined {
  for (const name of ['cf-connecting-ip', 'true-client-ip']) {
    const raw = req.headers[name];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
    if (value && IP_TEXT.test(value)) return value;
  }
  return undefined;
}

// ------------------------------------------------------------
// SECTION 2: Serving the built website (live site only)
// What it does: puts the files made by "npm run build -w client" in front of the API.
//   Order: security headers -> website files -> the API -> the page shell for any other address.
// Why: the website files go BEFORE the API so downloading a picture or script never triggers
//   a sign-in lookup in the database. Files in /assets have fingerprinted names, so browsers
//   may keep them for a year; everything else is re-checked each time.
// ------------------------------------------------------------
function withWebsite(api: express.Express): express.Express {
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  const indexFile = path.join(dist, 'index.html');

  api.set('trust proxy', 1);

  if (!existsSync(indexFile)) {
    console.warn(
      'ClaimTrack: client/dist was not found, so only the API is served. Run "npm run build -w client".',
    );
    return api;
  }

  const site = express();
  site.disable('x-powered-by');
  site.set('trust proxy', 1);
  site.use(helmet());
  site.use(
    express.static(dist, {
      index: false,
      setHeaders: (res, filePath) => {
        const inAssets = filePath.includes(`${path.sep}assets${path.sep}`);
        res.setHeader(
          'Cache-Control',
          inAssets ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    }),
  );
  site.use(api);
  // Any other address (for example /claims/123) is a page inside the website: send the shell.
  site.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile, (error) => {
      if (error) next(error);
    });
  });
  return site;
}

// ------------------------------------------------------------
// SECTION 3: Start listening
// ------------------------------------------------------------
const isProduction = env.NODE_ENV === 'production';
const api = createApp();
const handler = isProduction ? withWebsite(api) : api;

const server = http.createServer((req, res) => {
  if (isProduction) {
    const ip = visitorIp(req);
    if (ip) req.headers['x-forwarded-for'] = ip;
  }
  handler(req, res);
});

server.listen(env.PORT, () => {
  console.log(`ClaimTrack listening on port ${env.PORT} (${env.NODE_ENV})`);
});
