/**
 * ============================================================
 * FILE: client/src/pages/PrivacyPage.test.tsx
 * PURPOSE: Proves the privacy notice is public, shows the notice version people accept, covers the main
 *   topics, is honest about the demo's limits, and sits in a frame without landing-page section links.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page inside the public frame with a fake server that says nobody
 *   is signed in, then checks headings, the version number and links.
 * RELATED REQUIREMENT: Goal 4 (data protection, Act 843); Goal 2 (accessibility); Section 9 (tests)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_NOTICE_VERSION } from '@claimtrack/shared';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { PublicLayout } from '@/layouts/PublicLayout';
import { setCsrfToken } from '@/lib/api';
import PrivacyPage from './PrivacyPage';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

function renderPrivacy() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/privacy']}>
          <Routes>
            <Route element={<PublicLayout showSections={false} />}>
              <Route path="/privacy" element={<PrivacyPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(reply(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } })),
  );
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

describe('the privacy notice', () => {
  it('shows the notice version that customers accept', async () => {
    renderPrivacy();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /How ClaimTrack treats your information/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`version ${PRIVACY_NOTICE_VERSION}`))).toBeInTheDocument();
  });

  it('covers the main topics, one heading each', async () => {
    renderPrivacy();
    await screen.findByRole('heading', { level: 1 });
    for (const name of [
      'What we collect',
      'Why we use it',
      'Who can see what',
      'How it is protected',
      'Cookies and your browser',
      'Your rights',
      'What this demo cannot promise',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
  });

  it('is honest that nothing is sent by email and there is no password reset yet', async () => {
    renderPrivacy();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText(/No real email or SMS is sent/)).toBeInTheDocument();
    expect(screen.getByText(/no “forgot my password” feature/)).toBeInTheDocument();
  });

  it('has no landing-page section links or menu button, and is public (no sign-in needed)', async () => {
    renderPrivacy();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
    // The footer still offers the sign-in pages.
    expect(screen.getByRole('link', { name: 'Customer sign-in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('links to the profile page for people who are signed in', async () => {
    renderPrivacy();
    expect(await screen.findByRole('link', { name: 'profile page' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });
});
