/**
 * ============================================================
 * FILE: client/src/pages/LoginPage.tsx
 * PURPOSE: The sign-in page.
 * USED BY: client/src/AppRoutes.tsx (at /login).
 * HOW IT WORKS (plain English): 1) the answers are checked in the browser with the SAME rules
 *   the server uses (shared package), so mistakes show instantly 2) then the server checks
 *   again; a wrong password gets one vague message (it never says which part was wrong)
 *   3) a locked account or too many tries shows the server's own message 4) on success the
 *   route guard moves the person to their home page. In development and demo mode, shortcut
 *   buttons fill in a demo email (never the password).
 * RELATED REQUIREMENT: Section 5.1 (login, lockout); Goal 2 (accessible forms)
 * ============================================================
 */

import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { fieldErrorsFromZod, loginSchema, type FieldErrors } from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { ApiError, messageFor } from '@/lib/api';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { transition } from '@/motion.config';

// ------------------------------------------------------------
// SECTION 1: Demo shortcuts (email only, never the password)
// ------------------------------------------------------------
const SHOW_DEMO_SHORTCUTS = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'kojo.appiah@claimtrack.demo' },
  { label: 'Claims officer', email: 'kofi.asante@claimtrack.demo' },
  { label: 'Supervisor', email: 'kwame.boateng@claimtrack.demo' },
  { label: 'Administrator', email: 'efua.owusu@claimtrack.demo' },
];

// ------------------------------------------------------------
// SECTION 2: The page
// ------------------------------------------------------------

/** Draws the sign-in form. */
export default function LoginPage() {
  const { signIn } = useAuth();
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ email, password });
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

  function useDemo(demoEmail: string): void {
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
      <h1 className="text-h1">Sign in</h1>
      <p className="mt-1 text-ink/70">Welcome back. Sign in to follow your claims.</p>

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

      <p className="mt-6 text-center">
        New here?{' '}
        <Link to="/register" className="font-semibold text-brand underline underline-offset-4">
          Create a customer account
        </Link>
      </p>

      {SHOW_DEMO_SHORTCUTS ? (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-sm font-semibold">Demo accounts</p>
          <p className="text-sm text-ink/70">
            Fills in the email only. The demo password is in the README.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.email}
                variant="secondary"
                onClick={() => useDemo(account.email)}
              >
                {account.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
