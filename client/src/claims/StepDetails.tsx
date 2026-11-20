/**
 * ============================================================
 * FILE: client/src/claims/StepDetails.tsx
 * PURPOSE: Step 3: what happened, the estimated loss and (for motor claims) the vehicle.
 * USED BY: client/src/pages/ClaimWizardPage.tsx
 * HOW IT WORKING (plain English): the same pattern as step 2: shared rules check every answer,
 *   mistakes show after a field is left or Continue is pressed, and the step saves by itself
 *   once valid. The vehicle question appears only for motor claim types, because the shared
 *   rule says only those need one. The loss is typed as text (people type "4,500") and turned
 *   into a number for the check.
 * RELATED REQUIREMENT: Section 5.3 (wizard step 3); Section 5.1 (validate input)
 * ============================================================
 */

import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  detailsStepSchemaFor,
  fieldErrorsFromZod,
  requiresVehicle,
  type FieldErrors,
} from '@claimtrack/shared';
import { Input } from '@/components/Input';
import { Textarea } from '@/components/Textarea';
import { api } from '@/lib/api';
import { SaveIndicator } from './SaveIndicator';
import { StepFooter } from './StepFooter';
import type { DetailsStepProps, DraftClaim } from './types';
import { useAutosave } from './useAutosave';

// ------------------------------------------------------------
// SECTION 1: Answers on screen
// ------------------------------------------------------------
type Values = { incidentDescription: string; estimatedLoss: string; vehicleRegistration: string };

/** Turns the saved claim into the text shown in the fields. */
function valuesFrom(claim: DraftClaim): Values {
  return {
    incidentDescription: claim.incidentDescription ?? '',
    estimatedLoss: claim.estimatedLossGhs ? String(Number(claim.estimatedLossGhs)) : '',
    vehicleRegistration: claim.vehicleRegistration ?? '',
  };
}

/** "4,500" becomes 4500; blank becomes undefined (so the rule says "enter a number"). */
function lossToNumber(text: string): number | undefined {
  const cleaned = text.replace(/[\s,]/g, '');
  return cleaned === '' ? undefined : Number(cleaned);
}

/** The shape the shared rules and the server expect. */
function toInput(values: Values, needsVehicle: boolean) {
  return {
    incidentDescription: values.incidentDescription,
    estimatedLossGhs: lossToNumber(values.estimatedLoss),
    ...(needsVehicle ? { vehicleRegistration: values.vehicleRegistration } : {}),
  };
}

// ------------------------------------------------------------
// SECTION 2: The step
// ------------------------------------------------------------

/** Draws step 3. */
export function StepDetails({ claim, typeCode, onSaved, onBack, onNext }: DetailsStepProps) {
  const needsVehicle = requiresVehicle(typeCode);
  const schema = detailsStepSchemaFor(typeCode);

  const [values, setValues] = useState(() => valuesFrom(claim));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [continuing, setContinuing] = useState(false);

  const result = schema.safeParse(toInput(values, needsVehicle));
  const errors: FieldErrors = result.success ? {} : fieldErrorsFromZod(result.error);
  const message = (field: string) => (attempted || touched[field] ? errors[field]?.[0] : undefined);

  const autosave = useAutosave({
    value: values,
    ready: result.success,
    savedValue: claim.wizardStep >= 3 ? valuesFrom(claim) : null,
    save: async (current) => {
      const input = toInput(current, needsVehicle);
      const parsed = schema.parse(input);
      const response = await api.put<{ claim: { wizardStep: number } }>(
        `/claims/${claim.id}/details`,
        input,
      );
      onSaved({
        incidentDescription: parsed.incidentDescription,
        estimatedLossGhs: String(parsed.estimatedLossGhs),
        vehicleRegistration: parsed.vehicleRegistration,
        wizardStep: response.claim.wizardStep,
      });
    },
  });

  const change =
    (field: keyof Values) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((previous) => ({ ...previous, [field]: event.target.value }));
  const touch = (field: string) => () => setTouched((previous) => ({ ...previous, [field]: true }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setAttempted(true);
    if (!result.success) {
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
        {needsVehicle ? (
          <Input
            label="Vehicle registration number"
            hint="For example GR 4821-24."
            autoComplete="off"
            autoCapitalize="characters"
            value={values.vehicleRegistration}
            onChange={change('vehicleRegistration')}
            onBlur={touch('vehicleRegistration')}
            error={message('vehicleRegistration')}
          />
        ) : null}

        <Textarea
          label="What happened?"
          hint="Describe it in your own words: what happened, how, and who was involved. Please do not include card, bank or ID numbers."
          limit={2000}
          rows={6}
          value={values.incidentDescription}
          onChange={change('incidentDescription')}
          onBlur={touch('incidentDescription')}
          error={message('incidentDescription')}
        />

        <Input
          label="Estimated loss (GHS)"
          hint="Your best estimate in Ghana cedis. An officer will assess the real figure."
          inputMode="decimal"
          autoComplete="off"
          value={values.estimatedLoss}
          onChange={change('estimatedLoss')}
          onBlur={touch('estimatedLossGhs')}
          error={message('estimatedLossGhs')}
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
