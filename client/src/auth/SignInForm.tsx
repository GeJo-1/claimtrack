/**
 * ============================================================
 * FILE: client/src/auth/SignInForm.tsx
 * PURPOSE: The sign-in form shared by the three sign-in pages (customer, staff, administrator).
 * USED BY: client/src/pages/LoginPage.tsx, StaffLoginPage.tsx and AdminLoginPage.tsx.
 * HOW IT WORKS (plain English): 1) the answers are checked in the browser with the SAME rules
 *   the server uses (shared package), so mistakes show instantly 2) the form tells the server which
 *   sign-in page it came from; the server checks again, and a wrong password OR the wrong page gets the
 *   same vague message (it never says which part was wrong) 3) a locked account or too many tries shows
 *   the server's own message 4) on success the route guard moves the person to their home page
 *   5) in development and demo mode, shortcut buttons fill in a demo email for THIS page's kind of person
 *   (never the password) 6) small links lead to the other two sign-in pages.
 * RELATED REQUIREMENT: Section 5.1 (login, lockout); Section 4 (roles); Goal 2 (accessible forms)
 * ============================================================
 */

import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { fieldErrorsFromZod, loginSchema, type FieldErrors, type Portal } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ApiError, messageFor } from '@/lib/api';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { transition } from '@/motion.config';
import { useAuth } from './AuthContext';
import { PORTAL_ORDER, PORTAL_PAGES } from './portals';

// ------------------------------------------------------------
// SECTION 1: The form
// ------------------------------------------------------------

/** Draws the sign-in form for one of the three sign-in pages. */
export function SignInForm({ portal }: { portal: Portal }) {
  const page = PORTAL_PAGES[portal];
  const { signIn } = useAuth();
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Read when the page is drawn (not when the file loads), so tests can switch it on.
  const showDemoShortcuts = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true';
  const otherPages = PORTAL_ORDER.filter((other) => other !== portal);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password, portal });
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await signIn(parsed.data); // on success the route guard moves us to the home page
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setErrors(error.fieldErrors);
        focusFirstInvalid();
      }
      setFormError(messageFor(error));
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  function fillDemoEmail(demoEmail: string): void {
    setEmail(demoEmail);
    setErrors({});
    setFormError(null);
    passwordRef.current?.focus();
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition.base}
      className="rounded-hero border border-line bg-card p-6 shadow-raised sm:p-8"
    >
      <h1 className="text-h1">{page.heading}</h1>
      <p className="mt-1 text-ink/70">{page.intro}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
        <Input
          label="Email address"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={firstError(errors, 'email')}
        />
        <Input
          ref={passwordRef}
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={firstError(errors, 'password')}
          trailing={
            <Button
              variant="ghost"
              icon={showPassword ? 'eyeOff' : 'eye'}
              aria-label="Show password"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((shown) => !shown)}
              className="px-3!"
            />
          }
        />

        {formError ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-card border border-danger/40 bg-danger/10 p-3 text-sm font-medium text-danger"
          >
            <Icon name="warning" size={20} weight="duotone" className="mt-0.5 shrink-0" />
            {formError}
          </p>
        ) : null}

        <Button type="submit" size="lg" loading={busy} className="w-full">
          Sign in
        </Button>
      </form>

      {/* Only customers can register; staff and administrator accounts are created by an administrator. */}
      {portal === 'customer' ? (
        <p className="mt-6 text-center">
          New here?{' '}
          <Link to="/register" className="font-semibold text-brand underline underline-offset-4">
            Create a customer account
          </Link>
        </p>
      ) : null}

      {showDemoShortcuts ? (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-sm font-semibold">Demo accounts</p>
          <p className="text-sm text-ink/70">
            Fills in the email only. The demo password is in the README.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {page.demoAccounts.map((account) => (
              <Button
                key={account.email}
                variant="secondary"
                onClick={() => fillDemoEmail(account.email)}
              >
                {account.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <nav aria-label="Other sign-in pages" className="mt-6 border-t border-line pt-5 text-center">
        <p className="text-sm text-ink/70">{page.otherPagesPrefix}</p>
        <p className="mt-1 flex flex-wrap justify-center gap-x-5 gap-y-1">
          {otherPages.map((other) => (
            <Link
              key={other}
              to={PORTAL_PAGES[other].loginPath}
              className="font-semibold text-brand underline underline-offset-4"
            >
              {PORTAL_PAGES[other].signInLabel}
            </Link>
          ))}
        </p>
      </nav>
    </motion.div>
  );
}
