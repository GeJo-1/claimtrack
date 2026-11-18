/**
 * ============================================================
 * FILE: client/src/main.tsx
 * PURPOSE: The website's starting point: applies the brand, then draws the app.
 * USED BY: client/index.html (loaded as the first script).
 * HOW IT WORKS (plain English): 1) loads the stylesheet 2) copies brand colours
 *   into CSS variables 3) draws <App /> inside the #root element.
 * RELATED REQUIREMENT: Section 3: React + TypeScript + Vite
 * ============================================================
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { applyBrand } from '@/lib/applyBrand';
import App from './App';
import { MotionConfig } from 'motion/react';

// ------------------------------------------------------------
// SECTION 1: Start the app
// What it does: brand first, then draw. Stops with a clear message if #root is missing.
// ------------------------------------------------------------
applyBrand();

const container = document.getElementById('root');
if (!container) throw new Error('The #root element was not found in index.html');

createRoot(container).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
