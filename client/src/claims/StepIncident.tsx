/**
 * ============================================================
 * FILE: client/src/claims/StepIncident.tsx
 * PURPOSE: Step 2: policy number, date of the incident and where it happened.
 * USED BY: client/src/pages/ClaimWizardPage.tsx
 * HOW IT WORKING (plain English): 1) every answer is checked with the SAME rules the server
 *   uses (shared package), so the screen and the server never disagree 2) mistakes appear only
 *   after the person leaves a field or presses Continue, so nobody is scolded mid-typing
 *   3) once everything is valid the step saves by itself (see useAutosave) 4) Continue saves
 *   right away and moves on only if the save worked 5) the date picker is limited to the last
 *   365 days, the rule the server enforces (the calendar greys out every other day).
 * RELATED REQUIREMENT: Section 5.3 (wizard step 2); Section 5.1 (validate input)
 * ============================================================
 */

import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  INCIDENT_MAX_AGE_DAYS,
  fieldErrorsFromZod,
  incidentStepSchema,
  type FieldErrors,
} from '@claimtrack/shared';
import { DatePicker } from '@/components/DatePicker';
import { Input } from '@/components/Input';
import { api } from '@/lib/api';
import { SaveIndicator } from './SaveIndicator';
import { StepFooter } from './StepFooter';
import type { DraftClaim, StepProps } from './types';
import { useAutosave } from './useAutosave';

// ------------------------------------------------------------
// SECTION 1: Answers on screen
// ------------------------------------------------------------
type Values = { policyNumber: string; incidentDate: string; incidentLocation: string };

/** Turns the saved claim into the text shown in the fields. */
function valuesFrom(claim: DraftClaim): Values {
  return {
    policyNumber: claim.policyNumber ?? '',
    incidentDate: claim.incidentDate ? claim.incidentDate.slice(0, 10) : '',
    incidentLocation: claim.incidentLocation ?? '',
  };
}

/** The earliest and latest dates the date picker offers (today back to 365 days ago, in UTC). */
function dateLimits(): { min: string; max: string } {
  const today = new Date();
  const oldest = new Date(today.getTime() - INCIDENT_MAX_AGE_DAYS * 86_400_000);
  return { min: oldest.toISOString().slice(0, 10), max: today.toISOString().slice(0, 10) };
}

// ------------------------------------------------------------
// SECTION 2: The step
// ------------------------------------------------------------

/** Draws step 2. */
export function StepIncident({ claim, onSaved, onBack, onNext }: StepProps) {
  const [values, setValues] = useState(() => valuesFrom(claim));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [limits] = useState(dateLimits);

  const result = incidentStepSchema.safeParse(values);
  const errors: FieldErrors = result.success ? {} : fieldErrorsFromZod(result.error);
  const message = (field: string) => (attempted || touched[field] ? errors[field]?.[0] : undefined);

  const autosave = useAutosave({
    value: values,
    ready: result.success,
    savedValue: claim.wizardStep >= 2 ? valuesFrom(claim) : null,
    save: async (current) => {
      const parsed = incidentStepSchema.parse(current);
      const response = await api.put<{ claim: { wizardStep: number } }>(
        `/claims/${claim.id}/incident`,
        current,
      );
      onSaved({
        policyNumber: parsed.policyNumber,
        incidentDate: parsed.incidentDate,
        incidentLocation: parsed.incidentLocation,
        wizardStep: response.claim.wizardStep,
      });
    },
  });

  const change = (field: keyof Values) => (event: ChangeEvent<HTMLInputElement>) =>
    setValues((previous) => ({ ...previous, [field]: event.target.value }));
  const changeDate = (incidentDate: string) =>
    setValues((previous) => ({ ...previous, incidentDate }));
  const touch = (field: string) => () => setTouched((previous) => ({ ...previous, [field]: true }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setAttempted(true);
    if (!result.success) {
      // Move keyboard focus to the first field with a problem, once the messages are drawn.
      window.setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    setContinuing(true);
    const saved = await autosave.flush();
    setContinuing(false);
    if (saved) onNext();
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)}>
      <div className="grid gap-5">
        <Input
          label="Policy number"
          hint="Find it on your policy schedule, for example MTR-12345."
          autoComplete="off"
          autoCapitalize="characters"
          value={values.policyNumber}
          onChange={change('policyNumber')}
          onBlur={touch('policyNumber')}
          error={message('policyNumber')}
        />
        <DatePicker
          label="Date of the incident"
          hint="You can claim for incidents up to a year ago."
          min={limits.min}
          max={limits.max}
          value={values.incidentDate}
          onChange={changeDate}
          onBlur={touch('incidentDate')}
          error={message('incidentDate')}
        />
        <Input
          label="Where did it happen?"
          hint="A town, area or road is enough. For example: Madina, Accra."
          autoComplete="off"
          value={values.incidentLocation}
          onChange={change('incidentLocation')}
          onBlur={touch('incidentLocation')}
          error={message('incidentLocation')}
        />
      </div>

      <StepFooter
        onBack={onBack}
        nextLoading={continuing}
        status={
          <SaveIndicator
            busy={autosave.busy}
            dirty={autosave.dirty}
            ready={result.success}
            problem={autosave.problem}
          />
        }
      />
    </form>
  );
}
