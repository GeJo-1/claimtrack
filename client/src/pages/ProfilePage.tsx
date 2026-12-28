/**
 * ============================================================
 * FILE: client/src/pages/ProfilePage.tsx
 * PURPOSE: "My profile": see your own details, correct your name and phone, change your password, pick the
 *   light or dark look, and see which privacy notice you accepted.
 * USED BY: client/src/AppRoutes.tsx (at /profile, for every signed-in role).
 * HOW IT WORKS (plain English): 1) the page asks the server for the person's own details, and shows a loading
 *   shape, an error with "try again", or the page 2) your email address and role are shown but cannot be changed
 *   here (an administrator manages roles) 3) the details form checks your entries with the same rules as the
 *   server, shows a message under each wrong field, saves, then updates the name in the header straight away
 *   4) the password form needs your CURRENT password, checks the new one, and tells you that your other
 *   sign-ins have ended 5) the look (light or dark) is saved in this browser only 6) customers see when
 *   they accepted the privacy notice, and everyone can open it again.
 * RELATED REQUIREMENT: Section 5.1 (passwords); Goal 2 (accessibility); Goal 4 and Act 843 (correcting your details)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import {
  changePasswordSchema,
  fieldErrorsFromZod,
  profileSchema,
  ROLE_LABELS,
  type AuthUser,
  type FieldErrors,
  type ProfileData,
} from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, ApiError, messageFor } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { useApiData } from '@/lib/useApiData';
import { useTheme } from '@/lib/useTheme';

// ------------------------------------------------------------
// SECTION 1: Your details (name and phone)
// ------------------------------------------------------------

/** The details form. Mounted only after the profile has loaded, so it can start from the saved values. */
function DetailsCard({ profile }: { profile: ProfileData }) {
  const { updateUser } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone ?? '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (name: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = profileSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      const result = await api.put<{ user: AuthUser }>('/auth/profile', parsed.data);
      updateUser(result.user);
      // Show the phone number the way the server stored it (+233...).
      setValues((current) => ({ ...current, phone: parsed.data.phone ?? '' }));
      toast.success('Your details were saved.');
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
    <Card>
      <h2 className="flex items-center gap-3 text-h2">
        <Icon name="user" size={26} weight="duotone" accent />
        Your details
      </h2>

      <dl className="mt-4 grid gap-3 rounded-card bg-well p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-ink/70">Email address</dt>
          <dd className="mt-0.5 break-all">{profile.email}</dd>
        </div>
        <div>
          <dt className="font-semibold text-ink/70">Role</dt>
          <dd className="mt-0.5">{ROLE_LABELS[profile.role]}</dd>
        </div>
      </dl>
      <p className="mt-2 text-sm text-ink/70">
        Your email address and role cannot be changed here.
        {profile.role === 'CUSTOMER' ? '' : ' An administrator manages roles.'}
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-5">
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
          label="Phone number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint={
            profile.role === 'CUSTOMER'
              ? 'A Ghana number, for example 024 123 4567. Required for customers.'
              : 'A Ghana number, for example 024 123 4567. Optional.'
          }
          value={values.phone}
          onChange={set('phone')}
          error={firstError(errors, 'phone')}
        />

        {formError && Object.keys(errors).length === 0 ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {formError}
          </p>
        ) : null}

        <div>
          <Button type="submit" loading={busy} icon="check">
            Save details
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------
// SECTION 2: Password
// ------------------------------------------------------------
const NO_PASSWORDS = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** The password form. Needs the current password, so a borrowed, signed-in screen cannot lock you out. */
function PasswordCard() {
  const toast = useToast();
  const [values, setValues] = useState(NO_PASSWORDS);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (name: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [name]: event.target.value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await api.post('/auth/password', parsed.data);
      setValues(NO_PASSWORDS);
      toast.success('Your password was changed. Any other devices were signed out.');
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

  const type = show ? 'text' : 'password';
  return (
    <Card>
      <h2 className="flex items-center gap-3 text-h2">
        <Icon name="shield" size={26} weight="duotone" accent />
        Change your password
      </h2>
      <p className="mt-2 text-sm text-ink/70">
        You stay signed in here. Anywhere else you are signed in will be signed out.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-5">
        <Input
          label="Current password"
          type={type}
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={set('currentPassword')}
          error={firstError(errors, 'currentPassword')}
          trailing={
            <Button
              variant="ghost"
              icon={show ? 'eyeOff' : 'eye'}
              aria-label="Show passwords"
              aria-pressed={show}
              onClick={() => setShow((shown) => !shown)}
              className="px-3!"
            />
          }
        />
        <Input
          label="New password"
          type={type}
          autoComplete="new-password"
          hint="At least 10 characters, with a letter and a number."
          value={values.newPassword}
          onChange={set('newPassword')}
          error={firstError(errors, 'newPassword')}
        />
        <Input
          label="Confirm new password"
          type={type}
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={set('confirmPassword')}
          error={firstError(errors, 'confirmPassword')}
        />

        {formError && Object.keys(errors).length === 0 ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {formError}
          </p>
        ) : null}

        <div>
          <Button type="submit" loading={busy} icon="shield">
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------
// SECTION 3: Look, and privacy
// ------------------------------------------------------------

/** Light or dark. The choice is kept in this browser only. */
function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  return (
    <Card>
      <h2 className="flex items-center gap-3 text-h2">
        <Icon name="sun" size={26} weight="duotone" accent />
        Appearance
      </h2>
      <p className="mt-2 text-sm text-ink/70">Saved in this browser only, not on your account.</p>
      <div role="group" aria-label="Theme" className="mt-4 flex flex-wrap gap-3">
        <Button
          variant={theme === 'light' ? 'primary' : 'secondary'}
          icon="sun"
          aria-pressed={theme === 'light'}
          onClick={() => setTheme('light')}
        >
          Light
        </Button>
        <Button
          variant={theme === 'dark' ? 'primary' : 'secondary'}
          icon="moon"
          aria-pressed={theme === 'dark'}
          onClick={() => setTheme('dark')}
        >
          Dark
        </Button>
      </div>
    </Card>
  );
}

/** What the person agreed to, and a way back to the full notice. */
function PrivacyCard({ profile }: { profile: ProfileData }) {
  return (
    <Card>
      <h2 className="flex items-center gap-3 text-h2">
        <Icon name="seal" size={26} weight="duotone" accent />
        Privacy
      </h2>
      {profile.consent ? (
        <p className="mt-2 text-ink/85">
          You accepted privacy notice version {profile.consent.version} on{' '}
          {formatDateTime(profile.consent.acceptedAt)}.
        </p>
      ) : (
        <p className="mt-2 text-ink/85">
          Staff accounts are created by an administrator, so there is no sign-up consent to show.
        </p>
      )}
      <p className="mt-3">
        <Link to="/privacy" className="font-semibold underline underline-offset-4">
          Read the privacy notice
        </Link>
      </p>
    </Card>
  );
}

// ------------------------------------------------------------
// SECTION 4: The page
// ------------------------------------------------------------

/** Draws the profile page. */
export default function ProfilePage() {
  const profile = useApiData<ProfileData>('/auth/profile');

  return (
    <section className="mx-auto w-full max-w-3xl">
      <h1 className="text-h1">My profile</h1>
      <p className="mt-1 text-ink/70">
        Your details, your password and how the site looks for you.
      </p>

      {profile.loading ? (
        <div role="status" aria-label="Loading your profile" className="mt-6 grid gap-5">
          <Skeleton className="h-72" />
          <Skeleton className="h-64" />
        </div>
      ) : profile.error !== undefined || profile.data === undefined ? (
        <div className="mt-6">
          <ErrorState onRetry={profile.reload} />
        </div>
      ) : (
        <div className="mt-6 grid gap-5">
          <DetailsCard profile={profile.data} />
          <PasswordCard />
          <AppearanceCard />
          <PrivacyCard profile={profile.data} />
        </div>
      )}
    </section>
  );
}
