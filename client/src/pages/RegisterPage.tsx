/**
 * ============================================================
 * FILE: client/src/pages/RegisterPage.tsx
 * PURPOSE: Lets a new customer create an account.
 * USED BY: client/src/AppRoutes.tsx (at /register).
 * HOW IT WORKS (plain English): 1) every answer is checked in the browser with the same rules
 *   as the server (shared package) 2) the privacy notice must be accepted (the server records
 *   when, and which version) 3) only CUSTOMER accounts can be created here; staff accounts are
 *   created by an administrator 4) on success the person is signed in and the route guard moves
 *   them to their claims page.
 * RELATED REQUIREMENT: Section 5.1 (registration, consent); Data Protection Act, 2012 (Act 843)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import {
  PRIVACY_NOTICE_VERSION,
  fieldErrorsFromZod,
  registerSchema,
  type FieldErrors,
} from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { useToast } from '@/components/Toast';
import { ApiError, messageFor } from '@/lib/api';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { transition } from '@/motion.config';

// ------------------------------------------------------------
// SECTION 1: The page
// ------------------------------------------------------------
const EMPTY = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

/** Draws the registration form. */
export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [accepted, setAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (name: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = registerSchema.safeParse({ ...values, acceptPrivacyNotice: accepted });
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      const user = await register(parsed.data);
      toast.success(`Welcome, ${user.firstName}. Your account is ready.`);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setErrors(error.fieldErrors);
        focusFirstInvalid();
      }
      setFormError(messageFor(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition.base}
      className="rounded-hero border border-line bg-card p-6 shadow-raised sm:p-8"
    >
      <h1 className="text-h1">Create your account</h1>
      <p className="mt-1 text-ink/70">It takes a minute. You can then start and follow claims.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="First name"
            autoComplete="given-name"
            value={values.firstName}
            onChange={set('firstName')}
            error={firstError(errors, 'firstName')}
          />
          <Input
            label="Last name"
            autoComplete="family-name"
            value={values.lastName}
            onChange={set('lastName')}
            error={firstError(errors, 'lastName')}
          />
        </div>
        <Input
          label="Email address"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={values.email}
          onChange={set('email')}
          error={firstError(errors, 'email')}
        />
        <Input
          label="Phone number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint="A Ghana number, for example 024 123 4567."
          value={values.phone}
          onChange={set('phone')}
          error={firstError(errors, 'phone')}
        />
        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          hint="At least 10 characters, with a letter and a number."
          value={values.password}
          onChange={set('password')}
          error={firstError(errors, 'password')}
          trailing={
            <Button
              variant="ghost"
              icon={showPassword ? 'eyeOff' : 'eye'}
              aria-label="Show passwords"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((shown) => !shown)}
              className="px-3!"
            />
          }
        />
        <Input
          label="Confirm password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={set('confirmPassword')}
          error={firstError(errors, 'confirmPassword')}
        />

        <div>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              aria-invalid={firstError(errors, 'acceptPrivacyNotice') ? true : undefined}
              className="mt-1 size-5 shrink-0 accent-primary-500"
            />
            <span>
              I have read the privacy notice and I agree that my details may be used to handle my
              claims.
            </span>
          </label>
          {firstError(errors, 'acceptPrivacyNotice') ? (
            <p
              role="alert"
              className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger"
            >
              <Icon name="warning" size={18} weight="duotone" className="mt-0.5 shrink-0" />
              {firstError(errors, 'acceptPrivacyNotice')}
            </p>
          ) : null}
          <details className="mt-2 rounded-card border border-line p-3 text-sm">
            <summary className="cursor-pointer font-semibold">
              Read the privacy notice (version {PRIVACY_NOTICE_VERSION})
            </summary>
            <div className="mt-2 grid gap-2 text-ink/80">
              <p>
                <strong>This is a student demonstration system.</strong> Please use made-up details
                only. Do not enter real personal information.
              </p>
              <p>
                We use your name, contact details, claim answers and uploaded documents only to
                handle your claims. Only authorised claims staff can see them, and every access is
                recorded in an audit log. You can ask to see or correct your information. This
                follows the principles of the Data Protection Act, 2012 (Act 843).
              </p>
              <p>
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-4"
                >
                  Read the full privacy notice
                  <span className="sr-only"> (opens in a new tab)</span>
                </Link>
              </p>
            </div>
          </details>
        </div>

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
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-brand underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </motion.div>
  );
}
