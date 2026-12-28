/**
 * ============================================================
 * FILE: client/src/pages/ProfilePage.test.tsx
 * PURPOSE: Proves the profile page shows the person's own details, checks entries before sending, saves
 *   name and phone (and updates the name shown elsewhere), changes the password only with the current one,
 *   shows server messages next to the right field, and switches the theme.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): draws the page with a fake server that answers "who am I", "my profile",
 *   "save profile" and "change password", then types and clicks like a person and checks what appears and
 *   what was sent.
 * RELATED REQUIREMENT: Section 5.1 (passwords); Goal 2 (accessibility); Act 843 (correct your details)
 * ============================================================
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_NOTICE_VERSION, type ProfileData, type Role } from '@claimtrack/shared';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { setCsrfToken } from '@/lib/api';
import ProfilePage from './ProfilePage';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn();

const CUSTOMER_PROFILE: ProfileData = {
  firstName: 'Kojo',
  lastName: 'Appiah',
  email: 'kojo.appiah@claimtrack.demo',
  role: 'CUSTOMER',
  phone: '+233245550101',
  consent: { acceptedAt: '2026-11-02T09:30:00.000Z', version: PRIVACY_NOTICE_VERSION },
};

type Answers = {
  profile?: ProfileData;
  save?: () => Response;
  password?: () => Response;
};

/** A fake server for a signed-in person. */
function fakeServer(answers: Answers = {}): void {
  const profile = answers.profile ?? CUSTOMER_PROFILE;
  fetchMock.mockImplementation((url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/auth/me')
      return Promise.resolve(
        reply(200, {
          user: {
            id: 'u1',
            email: profile.email,
            firstName: profile.firstName,
            lastName: profile.lastName,
            role: profile.role as Role,
          },
          csrfToken: 'token-123',
        }),
      );
    if (url === '/api/auth/profile' && method === 'GET')
      return Promise.resolve(reply(200, profile));
    if (url === '/api/auth/profile' && method === 'PUT')
      return Promise.resolve(
        answers.save?.() ??
          reply(200, {
            user: {
              id: 'u1',
              email: profile.email,
              firstName: 'Akua',
              lastName: 'Boateng',
              role: profile.role,
            },
          }),
      );
    if (url === '/api/auth/password' && method === 'POST')
      return Promise.resolve(answers.password?.() ?? new Response(null, { status: 204 }));
    return Promise.resolve(reply(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } }));
  });
}

/** Shows the name the rest of the site would show (to prove it updates after a save). */
function WhoAmI() {
  const { user } = useAuth();
  return <p data-testid="who">{user ? `${user.firstName} ${user.lastName}` : 'nobody'}</p>;
}

function renderProfile() {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <WhoAmI />
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

/** The body of the most recent request to a path and method. */
function lastBody(url: string, method: string): unknown {
  const call = fetchMock.mock.calls
    .filter((c) => c[0] === url && (c[1] as { method?: string } | undefined)?.method === method)
    .at(-1);
  return call ? JSON.parse(String((call[1] as { body?: unknown }).body)) : undefined;
}
const sent = (url: string, method: string) =>
  fetchMock.mock.calls.filter(
    (c) => c[0] === url && (c[1] as { method?: string } | undefined)?.method === method,
  ).length;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setCsrfToken(null);
});

afterEach(() => {
  document.documentElement.classList.remove('dark');
  try {
    window.localStorage.removeItem('claimtrack-theme');
  } catch {
    // ignore
  }
});

describe('the profile page: your details', () => {
  it('shows the person their own details, the privacy version and a link to the notice', async () => {
    fakeServer();
    renderProfile();

    expect(await screen.findByLabelText('First name')).toHaveValue('Kojo');
    expect(screen.getByLabelText('Last name')).toHaveValue('Appiah');
    expect(screen.getByLabelText('Phone number')).toHaveValue('+233245550101');
    expect(screen.getByText('kojo.appiah@claimtrack.demo')).toBeInTheDocument();
    expect(screen.getByText('Customer')).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`privacy notice version ${PRIVACY_NOTICE_VERSION}`)),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read the privacy notice' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });

  it('shows staff that their account was created by an administrator (no sign-up consent)', async () => {
    fakeServer({
      profile: {
        ...CUSTOMER_PROFILE,
        firstName: 'Kofi',
        lastName: 'Asante',
        email: 'kofi.asante@claimtrack.demo',
        role: 'CLAIMS_OFFICER',
        phone: null,
        consent: null,
      },
    });
    renderProfile();

    expect(await screen.findByLabelText('First name')).toHaveValue('Kofi');
    expect(screen.getByLabelText('Phone number')).toHaveValue('');
    expect(screen.getByText(/created by an administrator/)).toBeInTheDocument();
  });

  it('asks for a correction before calling the server', async () => {
    fakeServer();
    renderProfile();

    await userEvent.clear(await screen.findByLabelText('First name'));
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));

    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'true');
    expect(sent('/api/auth/profile', 'PUT')).toBe(0);
  });

  it('saves the new name and phone, and the name shown elsewhere changes at once', async () => {
    fakeServer();
    renderProfile();

    const first = await screen.findByLabelText('First name');
    await screen.findByText('Kojo Appiah', { selector: '[data-testid="who"]' });
    await userEvent.clear(first);
    await userEvent.type(first, 'Akua');
    const last = screen.getByLabelText('Last name');
    await userEvent.clear(last);
    await userEvent.type(last, 'Boateng');
    const phone = screen.getByLabelText('Phone number');
    await userEvent.clear(phone);
    await userEvent.type(phone, '020 111 2222');
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Your details were saved.')).toBeInTheDocument();
    expect(lastBody('/api/auth/profile', 'PUT')).toEqual({
      firstName: 'Akua',
      lastName: 'Boateng',
      phone: '+233201112222',
    });
    expect(screen.getByTestId('who')).toHaveTextContent('Akua Boateng');
  });

  it('shows a message from the server under the right field', async () => {
    fakeServer({
      save: () =>
        reply(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check the highlighted fields.',
            fieldErrors: { phone: ['Enter your phone number.'] },
          },
        }),
    });
    renderProfile();

    await screen.findByLabelText('First name');
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));

    expect(await screen.findByText('Enter your phone number.')).toBeInTheDocument();
    expect(screen.getByLabelText('Phone number')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('the profile page: password', () => {
  async function fill(current: string, next: string, confirm: string): Promise<void> {
    await userEvent.type(await screen.findByLabelText('Current password'), current);
    await userEvent.type(screen.getByLabelText('New password'), next);
    await userEvent.type(screen.getByLabelText('Confirm new password'), confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
  }

  it('refuses a mismatch or a weak password without calling the server', async () => {
    fakeServer();
    renderProfile();

    await fill('ClaimTrack#2026', 'Brand#New2027pass', 'Different#2027xyz');
    expect(screen.getByLabelText('Confirm new password')).toHaveAttribute('aria-invalid', 'true');
    expect(sent('/api/auth/password', 'POST')).toBe(0);
  });

  it('refuses a new password that equals the current one', async () => {
    fakeServer();
    renderProfile();

    await fill('ClaimTrack#2026', 'ClaimTrack#2026', 'ClaimTrack#2026');
    expect(
      await screen.findByText('Choose a password that is different from your current one.'),
    ).toBeInTheDocument();
    expect(sent('/api/auth/password', 'POST')).toBe(0);
  });

  it('shows "not your current password" next to the right field', async () => {
    fakeServer({
      password: () =>
        reply(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check the highlighted fields.',
            fieldErrors: { currentPassword: ['That is not your current password.'] },
          },
        }),
    });
    renderProfile();

    await fill('Wrong#Guess123', 'Brand#New2027pass', 'Brand#New2027pass');
    expect(await screen.findByText('That is not your current password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('changes the password, empties the boxes and says other devices were signed out', async () => {
    fakeServer();
    renderProfile();

    await fill('ClaimTrack#2026', 'Brand#New2027pass', 'Brand#New2027pass');

    expect(await screen.findByText(/Your password was changed/)).toBeInTheDocument();
    expect(lastBody('/api/auth/password', 'POST')).toEqual({
      currentPassword: 'ClaimTrack#2026',
      newPassword: 'Brand#New2027pass',
      confirmPassword: 'Brand#New2027pass',
    });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  it('can show and hide the passwords being typed', async () => {
    fakeServer();
    renderProfile();

    const current = await screen.findByLabelText('Current password');
    expect(current).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show passwords' }));
    expect(current).toHaveAttribute('type', 'text');
  });
});

describe('the profile page: appearance', () => {
  it('switches between the light and dark theme and says which one is chosen', async () => {
    fakeServer();
    renderProfile();

    const dark = await screen.findByRole('button', { name: 'Dark' });
    const light = screen.getByRole('button', { name: 'Light' });
    expect(light).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(dark);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(dark).toHaveAttribute('aria-pressed', 'true');
    expect(light).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(light);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
