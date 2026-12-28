/**
 * ============================================================
 * FILE: client/src/a11y/accessibility.test.tsx
 * PURPOSE: Runs the axe accessibility checker over the building blocks and the public pages.
 * USED BY: "npm test" (client).
 * HOW IT WORKS (plain English): it draws each piece the way a visitor sees it (including the
 *   "something is wrong" versions of the forms and the open calendar), asks axe to inspect it, and
 *   fails with a list of problems if any are found. The first test deliberately feeds axe a broken
 *   image to prove the checker is really working and not quietly passing everything.
 *   Not covered here: colour contrast and keyboard order on real screens (see Stage 7.4), and the staff
 *   screens, which are built from the same parts checked below.
 * RELATED REQUIREMENT: Goal 2 (accessibility); Section 6 (WCAG 2.2 AA); Section 9 (accessibility checks)
 * ============================================================
 */

import { CLAIM_STATUSES } from '@claimtrack/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/Button';
import { Checkbox } from '@/components/Checkbox';
import { DatePicker } from '@/components/DatePicker';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Input } from '@/components/Input';
import { LogoMark } from '@/components/LogoMark';
import { Select } from '@/components/Select';
import { StatusPill } from '@/components/StatusPill';
import { Textarea } from '@/components/Textarea';
import { ThreadLoader } from '@/components/ThreadLoader';
import { ToastProvider } from '@/components/Toast';
import AdminLoginPage from '@/pages/AdminLoginPage';
import ForbiddenPage from '@/pages/ForbiddenPage';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import RegisterPage from '@/pages/RegisterPage';
import StaffLoginPage from '@/pages/StaffLoginPage';
import PrivacyPage from '@/pages/PrivacyPage';
import StaffPortalPage from '@/pages/StaffPortalPage';
import { accessibilityProblems } from './axeHelper';

// Sign-in is faked: these pages only need to exist, nobody is really signing in.
vi.mock('@/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { role: 'CUSTOMER', firstName: 'Test', lastName: 'User' },
    signIn: vi.fn(),
    register: vi.fn(),
  }),
}));

const noop = (): void => undefined;

/** Draws something inside the providers the real app gives it. */
function draw(node: ReactNode) {
  return render(
    <MemoryRouter>
      <ToastProvider>{node}</ToastProvider>
    </MemoryRouter>,
  );
}

// axe is thorough, and the first run in the test browser is slow, so these get extra time.
describe('accessibility (axe)', { timeout: 30_000 }, () => {
  it('really finds problems (proof the checker works)', async () => {
    const { container } = render(<img src="broken.png" />);
    const problems = await accessibilityProblems(container);
    expect(problems.some((line) => line.startsWith('image-alt'))).toBe(true);
  });

  describe('building blocks', () => {
    it('buttons, including icon-only and busy ones', async () => {
      const { container } = draw(
        <div>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button variant="ghost" icon="eye" aria-label="Show password" aria-pressed={false} />
        </div>,
      );
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('form fields, in their normal and their error versions', async () => {
      const { container } = draw(
        <form>
          <Input label="Email address" type="email" hint="We never share it." />
          <Input label="Phone number" error="Enter a Ghana phone number." />
          <Textarea label="What happened" limit={500} hint="Describe it in your own words." />
          <Textarea label="Notes" error="Please add a note." />
          <Checkbox label="I accept the privacy notice" />
          <Checkbox label="I confirm" error="You must confirm to continue." />
          <Select label="Claim type" value="motor" onChange={noop}>
            <option value="motor">Motor accident</option>
            <option value="fire">Fire</option>
          </Select>
        </form>,
      );
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the calendar date picker, closed and open', async () => {
      const { container } = draw(
        <DatePicker label="Date of the incident" value="2026-12-01" onChange={noop} />,
      );
      expect(await accessibilityProblems(container)).toEqual([]);

      fireEvent.click(screen.getByRole('button', { name: /Date of the incident/i }));
      await screen.findByRole('dialog');
      // The calendar opens in a layer on the page itself, so check the whole page body.
      expect(await accessibilityProblems(document.body)).toEqual([]);
    });

    it('empty, error and loading states, the logo, and every claim status pill', async () => {
      const { container } = draw(
        <div>
          <EmptyState icon="document" title="No claims yet" description="Start a claim any time." />
          <ErrorState onRetry={noop} />
          <ThreadLoader label="Loading claims" />
          <LogoMark />
          {CLAIM_STATUSES.map((status) => (
            <StatusPill key={status} status={status} />
          ))}
        </div>,
      );
      expect(await accessibilityProblems(container)).toEqual([]);
    });
  });

  describe('public pages', () => {
    it('the sign-in page, empty and showing its errors', async () => {
      const { container } = draw(<LoginPage />);
      expect(await accessibilityProblems(container)).toEqual([]);

      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
      await screen.findAllByRole('alert');
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the staff sign-in page, empty and showing its errors', async () => {
      const { container } = draw(<StaffLoginPage />);
      expect(await accessibilityProblems(container)).toEqual([]);

      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
      await screen.findAllByRole('alert');
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the administrator sign-in page, empty and showing its errors', async () => {
      const { container } = draw(<AdminLoginPage />);
      expect(await accessibilityProblems(container)).toEqual([]);

      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
      await screen.findAllByRole('alert');
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the staff portal landing page', async () => {
      const { container } = draw(<StaffPortalPage />);
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the privacy notice', async () => {
      const { container } = draw(<PrivacyPage />);
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the registration page, empty and showing its errors', async () => {
      const { container } = draw(<RegisterPage />);
      expect(await accessibilityProblems(container)).toEqual([]);

      fireEvent.submit(container.querySelector('form') as HTMLFormElement);
      await screen.findAllByRole('alert');
      expect(await accessibilityProblems(container)).toEqual([]);
    });

    it('the "page not found" and "not for your role" pages', async () => {
      const notFound = draw(<NotFoundPage />);
      expect(await accessibilityProblems(notFound.container)).toEqual([]);
      notFound.unmount();

      const forbidden = draw(<ForbiddenPage />);
      expect(await accessibilityProblems(forbidden.container)).toEqual([]);
    });
  });
});
