/**
 * ============================================================
 * FILE: client/src/App.tsx
 * PURPOSE: The root of the website. For now it shows the design gallery.
 * USED BY: client/src/main.tsx.
 * HOW IT WORKS (plain English): draws the DesignGallery page. In later
 *   steps this becomes the router that sends each URL to its page.
 * RELATED REQUIREMENT: Section 6.1: build a small design system first
 * ============================================================
 */

import { ToastProvider } from '@/components/Toast';
import DesignGallery from '@/pages/DesignGallery';
// ------------------------------------------------------------
// SECTION 1: The app
// ------------------------------------------------------------

/** Draws the whole website. */
export default function App() {
  return (
    <ToastProvider>
      <DesignGallery />
    </ToastProvider>
  );
}
