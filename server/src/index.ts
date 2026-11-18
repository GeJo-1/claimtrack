/**
 * ============================================================
 * FILE: server/src/index.ts
 * PURPOSE: The API's starting point: checks the settings, then starts listening.
 * USED BY: "npm run dev -w server" and "npm start -w server".
 * HOW IT WORKS (plain English): 1) importing env first checks the .env file
 *   2) builds the app 3) listens on the configured port.
 * RELATED REQUIREMENT: Section 3: Node.js + Express REST API in TypeScript
 * ============================================================
 */

import { env } from '@/config/env';
import { createApp } from '@/app';

// ------------------------------------------------------------
// SECTION 1: Start listening
// ------------------------------------------------------------
const app = createApp();

app.listen(env.PORT, () => {
  console.log(`ClaimTrack API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});
