/**
 * ============================================================
 * FILE: client/src/pages/AdminSettingsPage.tsx
 * PURPOSE: The administrator's "Settings" screen: the NIC deadline rules and the list of public holidays that
 *   do not count as working days.
 * USED BY: client/src/AppRoutes.tsx (at /admin/settings, administrators only; the server enforces it too).
 * HOW IT WORKS (plain English): 1) the top card holds the deadline rules: how many days to sign the discharge
 *   voucher, whether those are working or calendar days, how many working days to pay, when the clock turns
 *   amber and red, and which weekdays count as working days; a short list of sentences underneath says in plain
 *   words what the numbers you typed mean 2) "Save rules" sends them to the server, which checks them again and
 *   records the change in the audit log; "Restore the defaults" only fills the boxes with the built-in values,
 *   nothing changes until you press Save rules 3) the second card lists the public holidays by year; each can
 *   be edited or removed, and a new one can be added with the calendar 4) rules and holidays apply at once to
 *   every deadline, including claims that are already running, because deadlines are worked out when a screen
 *   is opened 5) the system name and the colours are part of the design and are NOT editable here.
 * RELATED REQUIREMENT: Section 5.6 (1) NIC SLA clock, rules and holidays configurable; Section 8 (settings page)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import {
  fieldErrorsFromZod,
  HOLIDAY_FIRST_DATE,
  HOLIDAY_LAST_DATE,
  holidaySchema,
  slaRulesSchema,
  type FieldErrors,
  type HolidayRow,
  type SettingsResponse,
  type SlaRules,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DatePicker } from '@/components/DatePicker';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Input } from '@/components/Input';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, ApiError, messageFor } from '@/lib/api';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { useApiData } from '@/lib/useApiData';

// ------------------------------------------------------------
// SECTION 1: Words and small helpers
// ------------------------------------------------------------
const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const WHOLE_NUMBER = 'Enter a whole number, for example 3.';

/** "Fri 25 Dec 2026" for "2026-12-25". The date is read as a plain calendar day, never shifted by a time zone. */
function inWords(iso: string): string {
  return new Date(`${iso}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** What the server says about a field, or the general message when there is no field to point at. */
function problemOf(error: unknown): { fields: FieldErrors; message: string } {
  return {
    fields: error instanceof ApiError ? error.fieldErrors : {},
    message: messageFor(error),
  };
}

/** The rules in plain sentences, from what is typed in the boxes. */
function sentencesFor(rules: SlaRules, holidayCount: number): string[] {
  const dayType = rules.dischargeVoucherDayType === 'working' ? 'working days' : 'calendar days';
  const days = [...rules.workingWeekdays]
    .sort((a, b) => a - b)
    .map((day) => WEEKDAY_NAMES[day - 1] ?? '')
    .filter(Boolean);
  return [
    `Discharge voucher: ${rules.dischargeVoucherDays} ${dayType} after liability is admitted.`,
    `Payment: ${rules.paymentWorkingDays} working days after the voucher is signed.`,
    `Amber when ${rules.amberWhenDaysLeft} days or fewer are left, red when ${rules.redWhenDaysLeft} or fewer.`,
    `Working days are ${days.join(', ')}; ${holidayCount} public ${holidayCount === 1 ? 'holiday is' : 'holidays are'} skipped.`,
  ];
}

// ------------------------------------------------------------
// SECTION 2: The deadline rules
// ------------------------------------------------------------
type RulesForm = {
  dischargeVoucherDays: string;
  dischargeVoucherDayType: 'working' | 'calendar';
  paymentWorkingDays: string;
  amberWhenDaysLeft: string;
  redWhenDaysLeft: string;
  workingWeekdays: number[];
};

const formFrom = (rules: SlaRules): RulesForm => ({
  dischargeVoucherDays: String(rules.dischargeVoucherDays),
  dischargeVoucherDayType: rules.dischargeVoucherDayType,
  paymentWorkingDays: String(rules.paymentWorkingDays),
  amberWhenDaysLeft: String(rules.amberWhenDaysLeft),
  redWhenDaysLeft: String(rules.redWhenDaysLeft),
  workingWeekdays: [...rules.workingWeekdays].sort((a, b) => a - b),
});

const NUMBER_FIELDS = [
  'dischargeVoucherDays',
  'paymentWorkingDays',
  'amberWhenDaysLeft',
  'redWhenDaysLeft',
] as const;

/** Turns the boxes into the rules, or says which boxes are not whole numbers. */
function rulesFrom(form: RulesForm): { rules?: unknown; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const numbers: Record<string, number> = {};
  for (const field of NUMBER_FIELDS) {
    const text = form[field].trim();
    if (/^\d+$/.test(text)) numbers[field] = Number(text);
    else errors[field] = [WHOLE_NUMBER];
  }
  if (Object.keys(errors).length > 0) return { errors };
  return {
    errors,
    rules: {
      ...numbers,
      dischargeVoucherDayType: form.dischargeVoucherDayType,
      workingWeekdays: form.workingWeekdays,
    },
  };
}

function RulesCard({
  rules,
  defaults,
  holidayCount,
  onSaved,
}: {
  rules: SlaRules;
  defaults: SlaRules;
  holidayCount: number;
  onSaved: (settings: SettingsResponse) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<RulesForm>(() => formFrom(rules));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(formFrom(rules));
  const set = <K extends keyof RulesForm>(key: K, value: RulesForm[K]): void =>
    setForm((current) => ({ ...current, [key]: value }));

  const toggleDay = (day: number): void =>
    set(
      'workingWeekdays',
      (form.workingWeekdays.includes(day)
        ? form.workingWeekdays.filter((chosen) => chosen !== day)
        : [...form.workingWeekdays, day]
      ).sort((a, b) => a - b),
    );

  // The sentences follow what is typed, but only while the boxes hold valid rules.
  const typed = rulesFrom(form);
  const parsed = typed.rules === undefined ? null : slaRulesSchema.safeParse(typed.rules);
  const preview = parsed?.success ? sentencesFor(parsed.data, holidayCount) : null;

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const checked = rulesFrom(form);
    const result = checked.rules === undefined ? null : slaRulesSchema.safeParse(checked.rules);
    if (checked.rules === undefined || result === null || !result.success) {
      setErrors(
        checked.rules === undefined
          ? checked.errors
          : result && !result.success
            ? fieldErrorsFromZod(result.error)
            : {},
      );
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const settings = await api.put<SettingsResponse>('/settings/sla-rules', result.data);
      toast.success('The deadline rules were saved and apply to every deadline now.');
      onSaved(settings);
    } catch (error) {
      const problem = problemOf(error);
      setErrors(problem.fields);
      if (Object.keys(problem.fields).length > 0) focusFirstInvalid();
      setFormError(problem.message);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Deadline rules">
      <Card className="grid gap-5 p-4 sm:p-6">
        <div>
          <h2 className="text-h2">NIC deadline rules</h2>
          <p className="mt-1 max-w-2xl text-ink/70">
            These decide when a claim&apos;s deadline is due and when its clock turns amber or red.
            Changes apply at once to every deadline, including claims that are already running.
          </p>
        </div>

        <form onSubmit={submit} noValidate className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Days to sign the discharge voucher"
              inputMode="numeric"
              autoComplete="off"
              value={form.dischargeVoucherDays}
              onChange={(event) => set('dischargeVoucherDays', event.target.value)}
              error={firstError(errors, 'dischargeVoucherDays')}
            />
            <Select
              label="Count those days as"
              value={form.dischargeVoucherDayType}
              onChange={(event) =>
                set(
                  'dischargeVoucherDayType',
                  event.target.value === 'calendar' ? 'calendar' : 'working',
                )
              }
              hint="Working days skip the days below that are not ticked, and public holidays."
            >
              <option value="working">Working days</option>
              <option value="calendar">Calendar days</option>
            </Select>
            <Input
              label="Working days allowed for payment"
              hint="Counted from the day the voucher is signed."
              inputMode="numeric"
              autoComplete="off"
              value={form.paymentWorkingDays}
              onChange={(event) => set('paymentWorkingDays', event.target.value)}
              error={firstError(errors, 'paymentWorkingDays')}
            />
            <div className="hidden sm:block" aria-hidden="true" />
            <Input
              label="Amber when this many days are left"
              inputMode="numeric"
              autoComplete="off"
              value={form.amberWhenDaysLeft}
              onChange={(event) => set('amberWhenDaysLeft', event.target.value)}
              error={firstError(errors, 'amberWhenDaysLeft')}
            />
            <Input
              label="Red when this many days are left"
              hint="Cannot be bigger than the amber number."
              inputMode="numeric"
              autoComplete="off"
              value={form.redWhenDaysLeft}
              onChange={(event) => set('redWhenDaysLeft', event.target.value)}
              error={firstError(errors, 'redWhenDaysLeft')}
            />
          </div>

          <fieldset className="grid gap-2">
            <legend className="font-semibold">Working days</legend>
            <p className="text-sm text-ink/70">
              Choose every weekday that counts as a working day.
            </p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_NAMES.map((name, index) => {
                const day = index + 1;
                const on = form.workingWeekdays.includes(day);
                return (
                  <Button
                    key={name}
                    variant={on ? 'primary' : 'secondary'}
                    aria-pressed={on}
                    {...(on ? { icon: 'check' as const } : {})}
                    onClick={() => toggleDay(day)}
                  >
                    {name}
                  </Button>
                );
              })}
            </div>
            {firstError(errors, 'workingWeekdays') ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {firstError(errors, 'workingWeekdays')}
              </p>
            ) : null}
          </fieldset>

          <div className="rounded-card bg-well p-4">
            <h3 className="font-semibold">What these rules mean</h3>
            {preview ? (
              <ul className="mt-2 grid gap-1 text-ink/80">
                {preview.map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-ink/70">
                Fix the highlighted boxes and the rules will be written out here.
              </p>
            )}
          </div>

          {formError && Object.keys(errors).length === 0 ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy} disabled={!dirty}>
              Save rules
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setForm(formFrom(defaults));
                setErrors({});
                setFormError(null);
              }}
            >
              Restore the defaults
            </Button>
            <p className="text-sm text-ink/70">
              {dirty
                ? 'You have changes that are not saved yet.'
                : 'The boxes show the rules in force.'}
            </p>
          </div>
        </form>
      </Card>
    </section>
  );
}

// ------------------------------------------------------------
// SECTION 3: Add or edit a public holiday
// ------------------------------------------------------------
function HolidayForm({
  holiday,
  onCancel,
  onSaved,
}: {
  /** Present when editing; absent when adding. */
  holiday: HolidayRow | undefined;
  onCancel: () => void;
  onSaved: (settings: SettingsResponse) => void;
}) {
  const [date, setDate] = useState(holiday?.date ?? '');
  const [name, setName] = useState(holiday?.name ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const parsed = holidaySchema.safeParse({ date, name });
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const settings = holiday
        ? await api.put<SettingsResponse>(`/settings/holidays/${holiday.id}`, parsed.data)
        : await api.post<SettingsResponse>('/settings/holidays', parsed.data);
      onSaved(settings);
    } catch (error) {
      const problem = problemOf(error);
      setErrors(problem.fields);
      if (Object.keys(problem.fields).length > 0) focusFirstInvalid();
      setFormError(problem.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 pb-2">
      <DatePicker
        label="Date"
        value={date}
        onChange={setDate}
        min={HOLIDAY_FIRST_DATE}
        max={HOLIDAY_LAST_DATE}
        error={firstError(errors, 'date')}
      />
      <Input
        label="Name"
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={firstError(errors, 'name')}
        data-autofocus
      />
      {formError && Object.keys(errors).length === 0 ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {holiday ? 'Save holiday' : 'Add holiday'}
        </Button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 4: The page
// ------------------------------------------------------------
type Choice =
  { kind: 'add' } | { kind: 'edit'; holiday: HolidayRow } | { kind: 'remove'; holiday: HolidayRow };

export default function AdminSettingsPage() {
  const toast = useToast();
  const list = useApiData<SettingsResponse>('/settings');

  // What the server last sent back, so the page redraws without reloading.
  const [latest, setLatest] = useState<SettingsResponse | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [removing, setRemoving] = useState(false);

  const settings = latest ?? list.data;

  async function confirmRemove(): Promise<void> {
    if (choice?.kind !== 'remove') return;
    setRemoving(true);
    try {
      const result = await api.del<SettingsResponse>(`/settings/holidays/${choice.holiday.id}`);
      setLatest(result);
      toast.success(`${choice.holiday.name} was removed from the holidays.`);
    } catch (problem) {
      toast.error(messageFor(problem));
    } finally {
      setChoice(null);
      setRemoving(false);
    }
  }

  const byYear = new Map<string, HolidayRow[]>();
  for (const day of settings?.holidays ?? []) {
    const year = day.date.slice(0, 4);
    byYear.set(year, [...(byYear.get(year) ?? []), day]);
  }

  return (
    <div className="grid gap-6">
      <div>
        <p className="eyebrow">Administration</p>
        <h1 className="text-h1">Settings</h1>
        <p className="mt-1 max-w-2xl text-ink/70">
          The deadline rules and the public holidays the NIC clock uses. Every change is written to
          the audit log.
        </p>
      </div>

      {settings === undefined && list.error === undefined ? (
        <div role="status" aria-label="Loading the settings" className="grid gap-3">
          <Skeleton className="h-72" />
          <Skeleton className="h-48" />
        </div>
      ) : settings === undefined ? (
        <ErrorState onRetry={list.reload} />
      ) : (
        <>
          <RulesCard
            key={JSON.stringify(settings.rules)}
            rules={settings.rules}
            defaults={settings.defaults}
            holidayCount={settings.holidays.length}
            onSaved={setLatest}
          />

          <section aria-label="Public holidays">
            <Card className="grid gap-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-h2">Public holidays</h2>
                  <p className="mt-1 max-w-2xl text-ink/70">
                    These days are skipped when counting working days.{' '}
                    {settings.holidays.length === 1
                      ? '1 holiday is listed.'
                      : `${settings.holidays.length} holidays are listed.`}{' '}
                    Eid dates depend on the moon being sighted, so check them each year.
                  </p>
                </div>
                <Button icon="plus" onClick={() => setChoice({ kind: 'add' })}>
                  Add holiday
                </Button>
              </div>

              {settings.holidays.length === 0 ? (
                <EmptyState
                  icon="clock"
                  title="No public holidays are listed"
                  description="Only weekends are skipped until you add some."
                />
              ) : (
                [...byYear.entries()].map(([year, days]) => (
                  <div key={year} className="grid gap-2">
                    <h3 className="ct-th">
                      {year} <span className="tabular">({days.length})</span>
                    </h3>
                    <ul className="grid gap-2">
                      {days.map((day) => (
                        <li
                          key={day.id}
                          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card bg-well p-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold">{day.name}</p>
                            <p className="tabular text-sm text-ink/70">{inWords(day.date)}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="secondary"
                              aria-label={`Edit ${day.name}`}
                              onClick={() => setChoice({ kind: 'edit', holiday: day })}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              aria-label={`Remove ${day.name}`}
                              onClick={() => setChoice({ kind: 'remove', holiday: day })}
                            >
                              Remove
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </Card>
          </section>

          <p className="max-w-2xl text-sm text-ink/70">
            The system name and colours are part of the design and are not changed here.
          </p>
        </>
      )}

      <Modal
        open={choice?.kind === 'add' || choice?.kind === 'edit'}
        onClose={() => setChoice(null)}
        title={
          choice?.kind === 'edit' ? `Edit holiday: ${choice.holiday.name}` : 'Add a public holiday'
        }
      >
        {choice?.kind === 'add' || choice?.kind === 'edit' ? (
          <HolidayForm
            holiday={choice.kind === 'edit' ? choice.holiday : undefined}
            onCancel={() => setChoice(null)}
            onSaved={(result) => {
              setLatest(result);
              setChoice(null);
              toast.success(
                choice.kind === 'edit' ? 'The holiday was updated.' : 'The holiday was added.',
              );
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={choice?.kind === 'remove'}
        title="Remove this holiday?"
        message={
          choice?.kind === 'remove'
            ? `${choice.holiday.name} (${inWords(choice.holiday.date)}) will count as a normal working day again. Deadlines of claims that are already running move with it.`
            : ''
        }
        confirmLabel="Remove"
        tone="danger"
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setChoice(null)}
      />
    </div>
  );
}
