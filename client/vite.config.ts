/**
 * ============================================================
 * FILE: client/vite.config.ts
 * PURPOSE: Configures Vite, the tool that runs and builds the website.
 * USED BY: "npm run dev -w client" and "npm run build -w client".
 * HOW IT WORKS (plain English): 1) turns on React and Tailwind
 *   2) lets us write "@/..." instead of long "../../" paths
 *   3) forwards any "/api" request to the server on port 4000.
 * RELATED REQUIREMENT: Section 3: React + TypeScript + Vite, Tailwind
 * ============================================================
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// ------------------------------------------------------------
// SECTION 1: Vite settings
// What it does: plugins, the "@" shortcut, and the dev-server proxy.
// Why: the proxy lets the website call the API without CORS trouble in development.
// ------------------------------------------------------------
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
});
