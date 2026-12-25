/**
 * ============================================================
 * FILE: client/vite.config.ts
 * PURPOSE: Configures Vite, the tool that runs and builds the website, and its tests.
 * USED BY: "npm run dev -w client", "npm run build -w client" and "npm test".
 * HOW IT WORKS (plain English): 1) turns on React and Tailwind
 *   2) lets us write "@/..." instead of long "../../" paths
 *   3) forwards any "/api" request to the server on port 4000, so the browser sees ONE site
 *   (this keeps cookies and the CSRF check simple) 4) sets up the test environment
 *   5) tells the build which size warning to use (see the note in SECTION 1).
 * RELATED REQUIREMENT: Section 3: React + TypeScript + Vite, Tailwind; Section 9 (tests);
 *   Section 6.4 (performance)
 * ============================================================
 */

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------
// SECTION 1: Vite settings
// What it does: plugins, the "@" shortcut, the dev-server proxy, the build and the test setup.
// Why: the proxy lets the website call the API without CORS trouble in development.
// Build note: the 3D hero is one big download (about 900 kB) but it is fetched on demand, only
//   for visitors on the landing page, so we raise Vite's default warning (500 kB) to 1000 kB.
//   The real size limits live in scripts/checkBudget.mjs ("npm run perf"), which fails when the
//   first download, a page or the hero grows past its budget.
// ------------------------------------------------------------
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
  build: { chunkSizeWarningLimit: 1000 },
  test: {
    environment: 'jsdom', // a pretend browser, so components can be tested without opening one
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
