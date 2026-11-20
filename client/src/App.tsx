/**
 * ============================================================
 * FILE: client/src/App.tsx
 * PURPOSE: The root of the website: sets up toasts, sign-in state and page routing.
 * USED BY: client/src/main.tsx.
 * HOW IT WORKS (plain English): wraps the pages in three layers, from the outside in:
 *   1) toasts (small pop-up messages) 2) sign-in state (who is signed in)
 *   3) the router (which page matches the web address).
 * RELATED REQUIREMENT: Section 3: React + TypeScript + Vite; Section 4 (roles)
 * ============================================================
 */

import { BrowserRouter } from 'react-router';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { AppRoutes } from './AppRoutes';

// ------------------------------------------------------------
// SECTION 1: The app
// ------------------------------------------------------------

/** Draws the whole website. */
export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
