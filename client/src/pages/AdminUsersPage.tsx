/**
 * ============================================================
 * FILE: client/src/pages/AdminUsersPage.tsx
 * PURPOSE: The administrator's "Users" screen: see every account, add a staff account, change a staff role,
 *   deactivate or reactivate an account, and give someone a new one-time password.
 * USED BY: client/src/AppRoutes.tsx (at /admin/users, administrators only; the server enforces it too).
 * HOW IT WORKS (plain English): 1) the list loads every account with its role, whether it is active or
 *   locked, the last sign-in and (for claims staff) how many open claims they hold; the search box and the two
 *   drop-downs narrow it on the screen 2) "Add staff account" asks for a name, an email address, an optional
 *   phone number and a role. The system makes a random starting password and shows it ONCE in a window that
 *   explains who it is for and where they sign in 3) "Change role", "Reset password" and "Deactivate" ask for
 *   confirmation first and say what will happen (for example that the person is signed out at once) 4) your
 *   own row has no actions: nobody can lock themselves out, so another administrator must act on it 5) the
 *   server holds every rule and writes the audit entry; this page only asks and shows the answer, including the
 *   server's own explanation when it refuses (for example "still holds 12 open claims").
 * RELATED REQUIREMENT: Section 4 (roles); Section 5.2 (user management); Goal 4 (accountability)
 * ============================================================
 */

import { useMemo, useState, type FormEvent } from 'react';
import {
  createUserSchema,
  fieldErrorsFromZod,
  isStaffRole,
  ROLE_LABELS,
  ROLES,
  STAFF_ROLES,
  type AdminUserRow,
  type FieldErrors,
  type StaffRole,
  type TemporaryPasswordResponse,
  type UsersResponse,
} from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { PORTAL_PAGES, portalForRole } from '@/auth/portals';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, ApiError, messageFor } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { useApiData } from '@/lib/useApiData';

// ------------------------------------------------------------
// SECTION 1: Words and small pieces
// ------------------------------------------------------------
const ROLE_HINT: Record<StaffRole, string> = {
  CLAIMS_OFFICER: 'Takes claims from the queue and works them. Signs in on the staff page.',
  SUPERVISOR:
    'Does what an officer does, and also assigns claims and gives final decisions. Signs in on the staff page.',
  ADMIN:
    'Manages users and settings. Cannot see claim contents. Signs in on the administrator page.',
};

const nameOf = (person: { firstName: string; lastName: string }): string =>
  `${person.firstName} ${person.lastName}`;

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

const asStaffRole = (value: string): StaffRole | undefined =>
  STAFF_ROLES.find((role) => role === value);

const PILL =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pr-3 pl-2 text-sm font-semibold text-ink shadow-[inset_0_1px_0_var(--lit)]';

/** Active or deactivated: an icon and a word, never colour alone. */
function AccountPill({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        PILL,
        active ? 'border-status-settled/35 bg-status-settled/14' : 'border-ink/20 bg-ink/8',
      )}
    >
      <Icon
        name={active ? 'check' : 'close'}
        size={18}
        weight="duotone"
        className={active ? 'text-status-settled' : 'text-ink'}
      />
      {active ? 'Active' : 'Deactivated'}
    </span>
  );
}

/** Shown while an account is locked after too many wrong passwords. */
function LockedPill() {
  return (
    <span className={cn(PILL, 'border-status-info/45 bg-status-info/16')}>
      <Icon name="warning" size={18} weight="duotone" className="text-status-info" />
      Locked
    </span>
  );
}

// ------------------------------------------------------------
// SECTION 2: The window that shows a one-time password
// ------------------------------------------------------------
type Reveal = { user: AdminUserRow; password: string; created: boolean };

function PasswordWindow({ reveal, onClose }: { reveal: Reveal | null; onClose: () => void }) {
  const toast = useToast();

  async function copy(password: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(password);
      toast.success('The password was copied.');
    } catch {
      toast.error('Could not copy it. Please select the password and copy it by hand.');
    }
  }

  const person = reveal ? nameOf(reveal.user) : '';
  const door = reveal ? PORTAL_PAGES[portalForRole(reveal.user.role)] : null;
  return (
    <Modal
      open={reveal !== null}
      onClose={onClose}
      title={reveal?.created ? 'Account created' : 'New password'}
      size="md"
    >
      {reveal && door ? (
        <div className="grid gap-4 pb-2">
          <p className="text-ink/80">
            {reveal.created
              ? `The account for ${person} is ready.`
              : `${person} was signed out everywhere and has a new password.`}{' '}
            Give them this one-time password in person or by phone. It is shown only now and is not
            stored anywhere in readable form. If you close this window without noting it, use Reset
            password to make a new one.
          </p>
          <p className="rounded-card bg-well p-4 text-center font-mono text-h3 font-bold tracking-wider">
            <span className="sr-only">Password for {person}: </span>
            <span className="select-all">{reveal.password}</span>
          </p>
          <p className="text-sm text-ink/80">
            {person} signs in on the {door.name.toLowerCase()} page ({door.loginPath}) and should
            change this password under My profile straight away.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => void copy(reveal.password)}>
              Copy password
            </Button>
            <Button onClick={onClose} data-autofocus>
              I have noted it
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

// ------------------------------------------------------------
// SECTION 3: The "add a staff account" form
// ------------------------------------------------------------
function CreateForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (result: TemporaryPasswordResponse) => void;
}) {
  const [values, setValues] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: 'CLAIMS_OFFICER' as StaffRole,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set =
    (name: 'firstName' | 'lastName' | 'email' | 'phone') =>
    (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const parsed = createUserSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      onCreated(await api.post<TemporaryPasswordResponse>('/users', parsed.data));
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        setErrors(error.fieldErrors);
        focusFirstInvalid();
      }
      setFormError(messageFor(error));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4 pb-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="First name"
          autoComplete="off"
          value={values.firstName}
          onChange={set('firstName')}
          error={firstError(errors, 'firstName')}
          data-autofocus
        />
        <Input
          label="Last name"
          autoComplete="off"
          value={values.lastName}
          onChange={set('lastName')}
          error={firstError(errors, 'lastName')}
        />
      </div>
      <Input
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="off"
        value={values.email}
        onChange={set('email')}
        error={firstError(errors, 'email')}
      />
      <Input
        label="Phone number (optional)"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        hint="A Ghana number, for example 024 123 4567."
        value={values.phone}
        onChange={set('phone')}
        error={firstError(errors, 'phone')}
      />
      <Select
        label="Role"
        value={values.role}
        onChange={(event) => {
          const role = asStaffRole(event.target.value);
          if (role) setValues((current) => ({ ...current, role }));
        }}
        hint={ROLE_HINT[values.role]}
      >
        {STAFF_ROLES.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABELS[role]}
          </option>
        ))}
      </Select>

      {formError && Object.keys(errors).length === 0 ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} icon="plus">
          Create account
        </Button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 4: The "change role" form
// ------------------------------------------------------------
function RoleForm({
  target,
  onCancel,
  onChanged,
}: {
  target: AdminUserRow;
  onCancel: () => void;
  onChanged: (user: AdminUserRow) => void;
}) {
  const [role, setRole] = useState<StaffRole>(
    isStaffRole(target.role) ? target.role : 'CLAIMS_OFFICER',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await api.put<{ user: AdminUserRow }>(`/users/${target.id}/role`, { role });
      onChanged(result.user);
    } catch (problem) {
      setError(messageFor(problem));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4 pb-2">
      <p className="text-ink/80">
        {nameOf(target)} is currently a {ROLE_LABELS[target.role]}. They will be signed out at once
        and must sign in again to use the new role.
      </p>
      <Select
        label="New role"
        value={role}
        onChange={(event) => {
          const next = asStaffRole(event.target.value);
          if (next) setRole(next);
        }}
        hint={ROLE_HINT[role]}
      >
        {STAFF_ROLES.map((option) => (
          <option key={option} value={option}>
            {ROLE_LABELS[option]}
          </option>
        ))}
      </Select>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={role === target.role}>
          Save role
        </Button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 5: One account on the list
// ------------------------------------------------------------
type Choice = 'role' | 'reset' | 'deactivate' | 'reactivate';

function UserCard({
  person,
  isSelf,
  onChoose,
}: {
  person: AdminUserRow;
  isSelf: boolean;
  onChoose: (choice: Choice, person: AdminUserRow) => void;
}) {
  const active = person.status === 'ACTIVE';
  const name = nameOf(person);
  return (
    <li>
      <Card className="grid gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="font-semibold">
              {name}
              {isSelf ? <span className="font-normal text-ink/70"> (you)</span> : null}
            </p>
            <p className="break-all text-sm text-ink/80">{person.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AccountPill active={active} />
            {person.locked ? <LockedPill /> : null}
          </div>
        </div>

        <p className="text-sm text-ink/80">
          <span className="font-semibold text-ink">{ROLE_LABELS[person.role]}</span>
          {person.openClaims !== null
            ? ` · ${plural(person.openClaims, 'open claim', 'open claims')}`
            : ''}
          {' · '}
          {person.lastLoginAt
            ? `Last signed in ${formatDateTime(person.lastLoginAt)}`
            : 'Has not signed in yet'}
        </p>

        {isSelf ? (
          <p className="text-sm text-ink/70">
            This is your account. To change it, ask another administrator.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {isStaffRole(person.role) ? (
              <Button
                variant="secondary"
                icon="user"
                aria-label={`Change role of ${name}`}
                onClick={() => onChoose('role', person)}
              >
                Change role
              </Button>
            ) : null}
            {active ? (
              <Button
                variant="secondary"
                icon="key"
                aria-label={`Reset password for ${name}`}
                onClick={() => onChoose('reset', person)}
              >
                Reset password
              </Button>
            ) : null}
            {active ? (
              <Button
                variant="ghost"
                aria-label={`Deactivate ${name}`}
                onClick={() => onChoose('deactivate', person)}
              >
                Deactivate
              </Button>
            ) : (
              <Button
                variant="secondary"
                icon="check"
                aria-label={`Reactivate ${name}`}
                onClick={() => onChoose('reactivate', person)}
              >
                Reactivate
              </Button>
            )}
          </div>
        )}
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 6: The page
// ------------------------------------------------------------
type Dialog = { kind: 'create' } | { kind: Choice; user: AdminUserRow };

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const list = useApiData<UsersResponse>('/users');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (list.data?.users ?? []).filter((person) => {
      if (roleFilter && person.role !== roleFilter) return false;
      if (statusFilter && person.status !== statusFilter) return false;
      if (!needle) return true;
      return `${person.firstName} ${person.lastName} ${person.email}`
        .toLowerCase()
        .includes(needle);
    });
  }, [list.data, search, roleFilter, statusFilter]);

  const closeDialog = (): void => setDialog(null);

  /** Runs the account change behind a confirmation window. */
  async function confirm(): Promise<void> {
    if (!dialog || dialog.kind === 'create' || dialog.kind === 'role') return;
    const target = dialog.user;
    setBusy(true);
    try {
      if (dialog.kind === 'deactivate') {
        await api.post(`/users/${target.id}/deactivate`);
        toast.success(`${nameOf(target)} was deactivated and signed out.`);
      } else if (dialog.kind === 'reactivate') {
        await api.post(`/users/${target.id}/reactivate`);
        toast.success(`${nameOf(target)} can sign in again.`);
      } else {
        const result = await api.post<TemporaryPasswordResponse>(
          `/users/${target.id}/reset-password`,
        );
        setReveal({ user: result.user, password: result.temporaryPassword, created: false });
      }
      setDialog(null);
      list.reload();
    } catch (problem) {
      toast.error(messageFor(problem));
      setDialog(null);
    } finally {
      setBusy(false);
    }
  }

  const target = dialog && dialog.kind !== 'create' ? dialog.user : null;
  const confirming =
    dialog &&
    (dialog.kind === 'deactivate' || dialog.kind === 'reactivate' || dialog.kind === 'reset');

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Administration</p>
          <h1 className="text-h1">Users</h1>
          <p className="mt-1 max-w-2xl text-ink/70">
            Add staff, change roles, switch accounts off and help people who are locked out. Every
            change is written to the audit log. Customers register themselves, and you cannot see
            their claims.
          </p>
        </div>
        <Button icon="plus" onClick={() => setDialog({ kind: 'create' })}>
          Add staff account
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          label="Search"
          type="search"
          hint="A name or an email address"
          autoComplete="off"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          label="Role"
          value={roleFilter}
          onChange={(event) => setRoleFilter(event.target.value)}
        >
          <option value="">All roles</option>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
        <Select
          label="Account"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="">Active and deactivated</option>
          <option value="ACTIVE">Active only</option>
          <option value="DEACTIVATED">Deactivated only</option>
        </Select>
      </div>

      {list.data === undefined && list.error === undefined ? (
        <div role="status" aria-label="Loading the accounts" className="grid gap-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : list.data === undefined ? (
        <ErrorState onRetry={list.reload} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="search"
          title="No accounts match"
          description="Try a different search, or set the role and account filters back to all."
        />
      ) : (
        <section aria-label="Accounts">
          <ul className="grid gap-3">
            {shown.map((person) => (
              <UserCard
                key={person.id}
                person={person}
                isSelf={person.id === me?.id}
                onChoose={(kind, chosen) => setDialog({ kind, user: chosen })}
              />
            ))}
          </ul>
          <p role="status" className="mt-4 text-sm text-ink/70">
            Showing {shown.length} of {list.data.total}{' '}
            {list.data.total === 1 ? 'account' : 'accounts'}.
            {list.data.total > list.data.users.length
              ? ` Only the first ${list.data.users.length} can be listed here.`
              : ''}
          </p>
        </section>
      )}

      <Modal open={dialog?.kind === 'create'} onClose={closeDialog} title="Add a staff account">
        <CreateForm
          onCancel={closeDialog}
          onCreated={(result) => {
            setDialog(null);
            setReveal({ user: result.user, password: result.temporaryPassword, created: true });
            list.reload();
          }}
        />
      </Modal>

      <Modal
        open={dialog?.kind === 'role'}
        onClose={closeDialog}
        title={target ? `Change role: ${nameOf(target)}` : 'Change role'}
      >
        {dialog?.kind === 'role' ? (
          <RoleForm
            target={dialog.user}
            onCancel={closeDialog}
            onChanged={(changed) => {
              setDialog(null);
              toast.success(`${nameOf(changed)} is now a ${ROLE_LABELS[changed.role]}.`);
              list.reload();
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirming)}
        title={
          dialog?.kind === 'deactivate'
            ? 'Deactivate this account?'
            : dialog?.kind === 'reactivate'
              ? 'Reactivate this account?'
              : 'Reset this password?'
        }
        message={
          !target
            ? ''
            : dialog?.kind === 'deactivate'
              ? `${nameOf(target)} will be signed out at once and will not be able to sign in.${
                  target.openClaims
                    ? ` Their ${plural(target.openClaims, 'open claim', 'open claims')} stay assigned to them until a supervisor reassigns them.`
                    : ''
                }`
              : dialog?.kind === 'reactivate'
                ? `${nameOf(target)} will be able to sign in again with their current password.`
                : `${nameOf(target)} will be signed out everywhere and get a new one-time password, which you will see once.`
        }
        confirmLabel={
          dialog?.kind === 'deactivate'
            ? 'Deactivate'
            : dialog?.kind === 'reactivate'
              ? 'Reactivate'
              : 'Reset password'
        }
        tone={dialog?.kind === 'deactivate' ? 'danger' : 'primary'}
        loading={busy}
        onConfirm={() => void confirm()}
        onCancel={closeDialog}
      />

      <PasswordWindow reveal={reveal} onClose={() => setReveal(null)} />
    </div>
  );
}
