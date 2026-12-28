/**
 * ============================================================
 * FILE: client/src/pages/AdminHomePage.tsx
 * PURPOSE: The administrator's home screen: the state of the system's accounts, claim types and deadline
 *   rules at a glance, the latest activity, and a way into every administration page.
 * USED BY: client/src/AppRoutes.tsx (at /admin, the home of administrators).
 * HOW IT WORKS (plain English): 1) four tiles with live counts (active accounts, locked accounts, claim
 *   types switched on, public holidays listed); each tile opens the page where that thing is managed
 *   2) "People by role" shows how many active accounts each of the four roles has 3) "Deadline rules"
 *   says, in plain English, the rules the SLA clock follows today 4) "Latest activity" shows the five
 *   newest audit entries 5) a note and quick links. Every part asks the server for its OWN data, so if one
 *   fails the others still show and only that part offers "Try again". It reads from the same endpoints
 *   the Users, Claim types, Settings and Audit pages use, so nothing new is stored and no claim content
 *   is ever read: administrators never see the contents of a claim.
 * RELATED REQUIREMENT: Section 4 (Administrator role); Section 5.6 (administration); Goal 3 (operational
 *   visibility); Goal 4 (accountability)
 * ============================================================
 */

import { Link } from 'react-router';
import {
  AUDIT_ACTION_LABELS,
  ROLE_LABELS,
  ROLES,
  type ClaimTypeSettingsResponse,
  type SettingsResponse,
  type SlaRules,
  type UsersResponse,
} from '@claimtrack/shared';
import { useAuth } from '@/auth/AuthContext';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon, type IconName } from '@/components/Icon';
import { LinkButton } from '@/components/LinkButton';
import { Skeleton } from '@/components/Skeleton';
import { formatDateTime } from '@/lib/format';
import { useApiData } from '@/lib/useApiData';
import type { AuditResponse } from '@/manage/types';

// ------------------------------------------------------------
// SECTION 1: One tile (same look as the staff dashboard tiles)
// ------------------------------------------------------------
function Tile({
  icon,
  label,
  value,
  to,
}: {
  icon: IconName;
  label: string;
  /** Undefined while the number is still on its way (or could not be loaded). */
  value: number | undefined;
  to: string;
}) {
  return (
    <li className="relative rounded-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <Card interactive className="flex items-center gap-4">
        <span className="ct-medal grid size-12 shrink-0 place-items-center rounded-full text-brand">
          <Icon name={icon} size={26} weight="duotone" accent />
        </span>
        <div className="min-w-0">
          <p className="tabular text-display leading-none font-bold">{value ?? '-'}</p>
          <Link to={to} className="font-semibold outline-none after:absolute after:inset-0">
            {label}
          </Link>
        </div>
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 2: Small helpers that turn data into plain sentences
// ------------------------------------------------------------
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** "1 day" or "3 days". */
const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`;

/** "Monday to Friday" for an unbroken run, otherwise the names in a list. Sunday-first numbers, as stored. */
function workingWeekText(weekdays: number[]): string {
  const sorted = [...new Set(weekdays)].sort((a, b) => a - b);
  const names = sorted.map((day) => WEEKDAY_NAMES[day] ?? '');
  const firstName = names[0] ?? '';
  const lastName = names[names.length - 1] ?? '';
  if (names.length === 0) return 'no working days';
  if (names.length === 1) return `${firstName} only`;
  const firstDay = sorted[0] ?? 0;
  const lastDay = sorted[sorted.length - 1] ?? 0;
  if (lastDay - firstDay === names.length - 1) return `${firstName} to ${lastName}`;
  return names.join(', ');
}

/** The deadline rules as short sentences a non-technical person can read aloud. */
function ruleSentences(rules: SlaRules): string[] {
  const voucherKind = rules.dischargeVoucherDayType === 'working' ? 'working' : 'calendar';
  return [
    `A discharge voucher is due within ${days(rules.dischargeVoucherDays)} (${voucherKind} days).`,
    `Payment is due within ${days(rules.paymentWorkingDays)} (working days) of the voucher being signed.`,
    `A deadline turns amber with ${days(rules.amberWhenDaysLeft)} left and red with ${days(rules.redWhenDaysLeft)} left.`,
    `Working days are ${workingWeekText(rules.workingWeekdays)}, not counting public holidays.`,
  ];
}

// ------------------------------------------------------------
// SECTION 3: "People by role"
// ------------------------------------------------------------
function PeopleByRole({ result }: { result: ReturnType<typeof useApiData<UsersResponse>> }) {
  const { data, loading, reload } = result;
  const users = data?.users ?? [];
  const active = users.filter((person) => person.status === 'ACTIVE');
  const deactivated = users.length - active.length;
  const counts = ROLES.map((role) => ({
    role,
    count: active.filter((person) => person.role === role).length,
  }));
  const biggest = Math.max(1, ...counts.map((entry) => entry.count));

  return (
    <section aria-labelledby="people-title" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="people-title" className="text-h3">
            People by role
          </h2>
          <p className="text-ink/70">Active accounts only.</p>
        </div>
        <Link
          to="/admin/users"
          className="font-semibold text-brand underline-offset-2 hover:underline"
        >
          Manage users
        </Link>
      </div>

      <div className="mt-4">
        {data === undefined && loading ? (
          <div role="status" aria-label="Loading people by role" className="grid gap-2">
            <Skeleton className="h-32" />
          </div>
        ) : data === undefined ? (
          <ErrorState onRetry={reload} />
        ) : (
          <Card>
            <ul className="grid gap-4">
              {counts.map(({ role, count }) => (
                <li key={role} className="grid gap-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold">{ROLE_LABELS[role]}</span>
                    <span className="tabular font-semibold">{count}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-well">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${(count / biggest) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink/70">
              {deactivated === 0
                ? 'No accounts are deactivated.'
                : `${deactivated} ${deactivated === 1 ? 'account is' : 'accounts are'} deactivated and not counted above.`}
              {data.total > users.length
                ? ` Counts cover the first ${users.length} of ${data.total} accounts.`
                : ''}
            </p>
          </Card>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 4: "Deadline rules"
// ------------------------------------------------------------
function DeadlineRules({ result }: { result: ReturnType<typeof useApiData<SettingsResponse>> }) {
  const { data, loading, reload } = result;

  return (
    <section aria-labelledby="rules-title" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="rules-title" className="text-h3">
            Deadline rules
          </h2>
          <p className="text-ink/70">What the deadline clock follows today.</p>
        </div>
        <Link
          to="/admin/settings"
          className="font-semibold text-brand underline-offset-2 hover:underline"
        >
          Change settings
        </Link>
      </div>

      <div className="mt-4">
        {data === undefined && loading ? (
          <div role="status" aria-label="Loading deadline rules" className="grid gap-2">
            <Skeleton className="h-32" />
          </div>
        ) : data === undefined ? (
          <ErrorState onRetry={reload} />
        ) : (
          <Card>
            <ul className="grid gap-3">
              {ruleSentences(data.rules).map((sentence) => (
                <li key={sentence} className="flex items-start gap-3">
                  <Icon
                    name="clock"
                    size={20}
                    weight="duotone"
                    accent
                    className="mt-0.5 shrink-0"
                  />
                  <span>{sentence}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 5: "Latest activity"
// ------------------------------------------------------------
function LatestActivity({ result }: { result: ReturnType<typeof useApiData<AuditResponse>> }) {
  const { data, loading, reload } = result;
  const entries = data?.entries ?? [];

  return (
    <section aria-labelledby="activity-title" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="activity-title" className="text-h3">
            Latest activity
          </h2>
          <p className="text-ink/70">The five newest entries in the audit log.</p>
        </div>
        <Link
          to="/manage/audit"
          className="font-semibold text-brand underline-offset-2 hover:underline"
        >
          Open the audit log
        </Link>
      </div>

      <div className="mt-4">
        {data === undefined && loading ? (
          <div role="status" aria-label="Loading latest activity" className="grid gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-16" />
            ))}
          </div>
        ) : data === undefined ? (
          <ErrorState onRetry={reload} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon="document"
            title="Nothing has been recorded yet"
            description="Actions such as sign-ins, claim changes and settings changes will appear here."
          />
        ) : (
          <ul className="grid gap-2">
            {entries.slice(0, 5).map((entry) => (
              <li key={entry.id}>
                <Card className="grid gap-x-4 gap-y-1 p-3 sm:grid-cols-[12rem_1fr] sm:p-4">
                  <p className="text-sm text-ink/70">{formatDateTime(entry.createdAt)}</p>
                  <div className="min-w-0">
                    <p className="font-semibold">{AUDIT_ACTION_LABELS[entry.action]}</p>
                    <p className="text-sm">
                      {entry.actorLabel ?? 'System'}
                      {entry.actorRole ? (
                        <span className="text-ink/70"> · {ROLE_LABELS[entry.actorRole]}</span>
                      ) : null}
                    </p>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 6: The page
// ------------------------------------------------------------

/** Draws the administrator home. */
export default function AdminHomePage() {
  const { user } = useAuth();
  const users = useApiData<UsersResponse>('/users');
  const claimTypes = useApiData<ClaimTypeSettingsResponse>('/claim-type-settings');
  const settings = useApiData<SettingsResponse>('/settings');
  const audit = useApiData<AuditResponse>('/audit?limit=5');

  // Tile numbers stay undefined (shown as "-") until their data has arrived.
  const people = users.data?.users;
  const activeCount = people?.filter((person) => person.status === 'ACTIVE').length;
  const lockedCount = people?.filter((person) => person.locked).length;
  const typesOn = claimTypes.data?.claimTypes.filter((type) => type.isActive).length;
  const holidayCount = settings.data?.holidays.length;

  return (
    <section>
      <p className="eyebrow">Administration</p>
      <h1 className="text-h1">Administrator home</h1>
      {user ? (
        <p className="mt-1 text-ink/70">
          Welcome back, {user.firstName}. You are signed in as {ROLE_LABELS[user.role]}.
        </p>
      ) : null}

      <ul aria-label="System at a glance" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon="users" label="Active accounts" value={activeCount} to="/admin/users" />
        <Tile icon="key" label="Locked accounts" value={lockedCount} to="/admin/users" />
        <Tile
          icon="queue"
          label="Claim types switched on"
          value={typesOn}
          to="/admin/claim-types"
        />
        <Tile
          icon="clock"
          label="Public holidays listed"
          value={holidayCount}
          to="/admin/settings"
        />
      </ul>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <PeopleByRole result={users} />
        <DeadlineRules result={settings} />
      </div>

      <div className="mt-8">
        <LatestActivity result={audit} />
      </div>

      <Card className="mt-8 flex items-start gap-4">
        <span className="ct-medal grid size-12 shrink-0 place-items-center rounded-full text-brand">
          <Icon name="shield" size={26} weight="duotone" accent />
        </span>
        <div className="min-w-0">
          <h2 className="text-h3">Claim contents stay private</h2>
          <p className="mt-1 text-ink/70">
            Administrators manage accounts, claim types and settings, and can read the audit log.
            They never see what is inside a claim. Every administrator action is recorded in the
            audit log.
          </p>
        </div>
      </Card>

      <div className="mt-8 flex flex-wrap gap-3">
        <LinkButton to="/manage/sla" variant="secondary" icon="clock">
          SLA monitor
        </LinkButton>
        <LinkButton to="/manage" variant="secondary" icon="dashboard">
          Management dashboard
        </LinkButton>
      </div>
    </section>
  );
}
