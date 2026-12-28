/**
 * ============================================================
 * FILE: client/src/pages/AdminClaimTypesPage.tsx
 * PURPOSE: The administrator's "Claim types" screen: see every type of claim, edit its name and description,
 *   switch it on or off for NEW claims, and manage the checklist of documents it asks customers for.
 * USED BY: client/src/AppRoutes.tsx (at /admin/claim-types, administrators only; the server enforces it too).
 * HOW IT WORKS (plain English): 1) each claim type is a card showing its name, its fixed code, whether it is on,
 *   and how many claims already use it 2) "Edit details" changes the words customers read; "Switch off" hides the
 *   type from people starting a new claim (claims that already use it carry on) 3) "Checklist" opens the type's
 *   documents; each can be edited, moved up or down, or removed 4) an item that customers have already uploaded
 *   files against cannot be removed (the page says so and the server refuses too); make it optional or rename it
 *   instead 5) types themselves cannot be created or deleted here, because the claim wizard depends on them
 *   6) after every change the server sends back the updated type and the card redraws at once; every change is
 *   written to the audit log by the server.
 * RELATED REQUIREMENT: Section 5.3 (claim types, required documents checklist); Section 5.2 (administration)
 * ============================================================
 */

import { useState, type FormEvent } from 'react';
import {
  checklistItemSchema,
  claimTypeDetailsSchema,
  fieldErrorsFromZod,
  MAX_CHECKLIST_ITEMS,
  type ChecklistItemRow,
  type ClaimTypeSettingsOne,
  type ClaimTypeSettingsResponse,
  type ClaimTypeSettingsRow,
  type FieldErrors,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';
import { api, ApiError, messageFor } from '@/lib/api';
import { claimTypeIcon } from '@/lib/claimTypeIcon';
import { cn } from '@/lib/cn';
import { firstError, focusFirstInvalid } from '@/lib/forms';
import { useApiData } from '@/lib/useApiData';

// ------------------------------------------------------------
// SECTION 1: Small pieces
// ------------------------------------------------------------
const PILL =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pr-3 pl-2 text-sm font-semibold text-ink shadow-[inset_0_1px_0_var(--lit)]';

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** On or off: an icon and a word, never colour alone. */
function StatePill({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        PILL,
        on ? 'border-status-settled/35 bg-status-settled/14' : 'border-ink/20 bg-ink/8',
      )}
    >
      <Icon
        name={on ? 'check' : 'close'}
        size={18}
        weight="duotone"
        className={on ? 'text-status-settled' : 'text-ink'}
      />
      {on ? 'On for new claims' : 'Switched off'}
    </span>
  );
}

/** Required or optional, in words. */
function NeedPill({ required }: { required: boolean }) {
  return (
    <span
      className={cn(
        PILL,
        required ? 'border-status-info/45 bg-status-info/16' : 'border-ink/20 bg-ink/8',
      )}
    >
      {required ? 'Required' : 'Optional'}
    </span>
  );
}

/** What the server says about a field, or the general message when there is no field to point at. */
function problemOf(error: unknown): { fields: FieldErrors; message: string } {
  return {
    fields: error instanceof ApiError ? error.fieldErrors : {},
    message: messageFor(error),
  };
}

// ------------------------------------------------------------
// SECTION 2: Edit a type's name and description
// ------------------------------------------------------------
function DetailsForm({
  row,
  onCancel,
  onSaved,
}: {
  row: ClaimTypeSettingsRow;
  onCancel: () => void;
  onSaved: (row: ClaimTypeSettingsRow) => void;
}) {
  const [name, setName] = useState(row.name);
  const [description, setDescription] = useState(row.description ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const parsed = claimTypeDetailsSchema.safeParse({ name, description });
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await api.put<ClaimTypeSettingsOne>(
        `/claim-type-settings/${row.id}`,
        parsed.data,
      );
      onSaved(result.claimType);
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
      <p className="text-sm text-ink/80">
        The code <span className="font-mono font-semibold">{row.code}</span> is fixed and cannot be
        changed. Only the words customers read can.
      </p>
      <Input
        label="Name"
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={firstError(errors, 'name')}
        data-autofocus
      />
      <Input
        label="Description (optional)"
        hint="One short sentence shown under the name when a customer chooses a type."
        autoComplete="off"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        error={firstError(errors, 'description')}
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
          Save details
        </Button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 3: Add or edit a checklist item
// ------------------------------------------------------------
function ItemForm({
  row,
  item,
  onCancel,
  onSaved,
}: {
  row: ClaimTypeSettingsRow;
  /** Present when editing; absent when adding. */
  item: ChecklistItemRow | undefined;
  onCancel: () => void;
  onSaved: (row: ClaimTypeSettingsRow) => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [need, setNeed] = useState<'required' | 'optional'>(
    item && !item.isRequired ? 'optional' : 'required',
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const parsed = checklistItemSchema.safeParse({
      name,
      description,
      isRequired: need === 'required',
    });
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error));
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = item
        ? await api.put<ClaimTypeSettingsOne>(
            `/claim-type-settings/${row.id}/documents/${item.id}`,
            parsed.data,
          )
        : await api.post<ClaimTypeSettingsOne>(
            `/claim-type-settings/${row.id}/documents`,
            parsed.data,
          );
      onSaved(result.claimType);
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
      <Input
        label="Document name"
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={firstError(errors, 'name')}
        data-autofocus
      />
      <Input
        label="Hint (optional)"
        hint="Helps the customer know what to upload, for example “A clear photo of every side”."
        autoComplete="off"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        error={firstError(errors, 'description')}
      />
      <Select
        label="Is it required?"
        value={need}
        onChange={(event) => setNeed(event.target.value === 'optional' ? 'optional' : 'required')}
        hint="Required items count towards the completeness score officers see. Nothing is ever blocked."
      >
        <option value="required">Required</option>
        <option value="optional">Optional</option>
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
        <Button type="submit" loading={busy}>
          {item ? 'Save item' : 'Add item'}
        </Button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------
// SECTION 4: One claim type
// ------------------------------------------------------------
type Choice =
  | { kind: 'details'; row: ClaimTypeSettingsRow }
  | { kind: 'toggle'; row: ClaimTypeSettingsRow }
  | { kind: 'add'; row: ClaimTypeSettingsRow }
  | { kind: 'edit'; row: ClaimTypeSettingsRow; item: ChecklistItemRow }
  | { kind: 'remove'; row: ClaimTypeSettingsRow; item: ChecklistItemRow };

function TypeCard({
  row,
  open,
  busy,
  onToggleOpen,
  onChoose,
  onMove,
}: {
  row: ClaimTypeSettingsRow;
  open: boolean;
  busy: boolean;
  onToggleOpen: () => void;
  onChoose: (choice: Choice) => void;
  onMove: (row: ClaimTypeSettingsRow, index: number, direction: -1 | 1) => void;
}) {
  const panelId = `checklist-${row.id}`;
  return (
    <li>
      <Card className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-start gap-3">
            <Icon
              name={claimTypeIcon(row.icon)}
              size={30}
              weight="duotone"
              className="mt-0.5 shrink-0 text-brand"
            />
            <div className="min-w-0">
              <h2 className="text-h3">{row.name}</h2>
              <p className="font-mono text-sm text-ink/70">{row.code}</p>
              {row.description ? <p className="mt-1 text-ink/80">{row.description}</p> : null}
            </div>
          </div>
          <StatePill on={row.isActive} />
        </div>

        <p className="text-sm text-ink/80">
          {row.claimCount === 0
            ? 'No claims use this type yet.'
            : `${plural(row.claimCount, 'claim uses', 'claims use')} this type.`}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon="pencil"
            aria-label={`Edit details of ${row.name}`}
            onClick={() => onChoose({ kind: 'details', row })}
          >
            Edit details
          </Button>
          <Button
            variant="secondary"
            aria-label={`${row.isActive ? 'Switch off' : 'Switch on'} ${row.name}`}
            onClick={() => onChoose({ kind: 'toggle', row })}
          >
            {row.isActive ? 'Switch off' : 'Switch on'}
          </Button>
          <Button
            variant="ghost"
            icon={open ? 'caretUp' : 'caretDown'}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={`Checklist (${row.checklist.length}) for ${row.name}`}
            onClick={onToggleOpen}
          >
            {`Checklist (${row.checklist.length})`}
          </Button>
        </div>

        {open ? (
          <div id={panelId} className="grid gap-3 border-t border-line pt-4">
            {row.checklist.length === 0 ? (
              <p className="text-ink/80">
                This type asks customers for no documents yet. Add the first one below.
              </p>
            ) : (
              <ol className="grid gap-3">
                {row.checklist.map((item, index) => (
                  <li key={item.id} className="rounded-card bg-well p-3 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <p className="font-semibold">{item.name}</p>
                      <NeedPill required={item.isRequired} />
                    </div>
                    {item.description ? (
                      <p className="mt-1 text-sm text-ink/80">{item.description}</p>
                    ) : null}
                    {item.fileCount > 0 ? (
                      <p className="mt-1 text-sm text-ink/70">
                        {plural(item.fileCount, 'file', 'files')} uploaded, so it cannot be removed.
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => onChoose({ kind: 'edit', row, item })}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        icon="caretUp"
                        disabled={busy || index === 0}
                        aria-label={`Move up ${item.name}`}
                        onClick={() => onMove(row, index, -1)}
                      >
                        Move up
                      </Button>
                      <Button
                        variant="secondary"
                        icon="caretDown"
                        disabled={busy || index === row.checklist.length - 1}
                        aria-label={`Move down ${item.name}`}
                        onClick={() => onMove(row, index, 1)}
                      >
                        Move down
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={item.fileCount > 0}
                        aria-label={`Remove ${item.name}`}
                        onClick={() => onChoose({ kind: 'remove', row, item })}
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <div>
              <Button
                icon="plus"
                disabled={row.checklist.length >= MAX_CHECKLIST_ITEMS}
                aria-label={`Add item to ${row.name}`}
                onClick={() => onChoose({ kind: 'add', row })}
              >
                Add item
              </Button>
              {row.checklist.length >= MAX_CHECKLIST_ITEMS ? (
                <p className="mt-2 text-sm text-ink/70">
                  A checklist can hold at most {MAX_CHECKLIST_ITEMS} items.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>
    </li>
  );
}

// ------------------------------------------------------------
// SECTION 5: The page
// ------------------------------------------------------------
export default function AdminClaimTypesPage() {
  const toast = useToast();
  const list = useApiData<ClaimTypeSettingsResponse>('/claim-type-settings');

  // Types the server has sent back since the list was loaded, so a card redraws without reloading the page.
  const [updated, setUpdated] = useState<Record<string, ClaimTypeSettingsRow>>({});
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const rows = (list.data?.claimTypes ?? []).map((row) => updated[row.id] ?? row);

  const remember = (row: ClaimTypeSettingsRow): void =>
    setUpdated((current) => ({ ...current, [row.id]: row }));

  const toggleOpen = (id: string): void =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** A form saved its change: redraw the card, say so, close the window and open the checklist. */
  function saved(row: ClaimTypeSettingsRow, message: string, openChecklist = false): void {
    remember(row);
    if (openChecklist) setOpenIds((current) => new Set(current).add(row.id));
    setChoice(null);
    toast.success(message);
  }

  /** The confirmation windows: switch on or off, and remove an item. */
  async function confirm(): Promise<void> {
    if (!choice || (choice.kind !== 'toggle' && choice.kind !== 'remove')) return;
    setBusyId(choice.row.id);
    try {
      if (choice.kind === 'toggle') {
        const action = choice.row.isActive ? 'deactivate' : 'activate';
        const result = await api.post<ClaimTypeSettingsOne>(
          `/claim-type-settings/${choice.row.id}/${action}`,
        );
        remember(result.claimType);
        toast.success(
          result.claimType.isActive
            ? `${result.claimType.name} is on for new claims.`
            : `${result.claimType.name} is switched off for new claims.`,
        );
      } else {
        const result = await api.del<ClaimTypeSettingsOne>(
          `/claim-type-settings/${choice.row.id}/documents/${choice.item.id}`,
        );
        remember(result.claimType);
        toast.success(`${choice.item.name} was removed from the checklist.`);
      }
    } catch (problem) {
      toast.error(messageFor(problem));
    } finally {
      setChoice(null);
      setBusyId(null);
    }
  }

  /** Moves one checklist item up or down by sending the whole new order. */
  async function move(row: ClaimTypeSettingsRow, index: number, direction: -1 | 1): Promise<void> {
    const ids = row.checklist.map((item) => item.id);
    const other = index + direction;
    const a = ids[index];
    const b = ids[other];
    if (a === undefined || b === undefined) return;
    ids[index] = b;
    ids[other] = a;

    setBusyId(row.id);
    try {
      const result = await api.put<ClaimTypeSettingsOne>(
        `/claim-type-settings/${row.id}/documents/order`,
        { ids },
      );
      remember(result.claimType);
    } catch (problem) {
      toast.error(messageFor(problem));
    } finally {
      setBusyId(null);
    }
  }

  const toggling = choice?.kind === 'toggle' ? choice : null;
  const removing = choice?.kind === 'remove' ? choice : null;

  return (
    <div className="grid gap-6">
      <div>
        <p className="eyebrow">Administration</p>
        <h1 className="text-h1">Claim types</h1>
        <p className="mt-1 max-w-2xl text-ink/70">
          Change the words customers read and the documents each type of claim asks for. The types
          themselves are fixed. Every change is written to the audit log.
        </p>
      </div>

      {list.data === undefined && list.error === undefined ? (
        <div role="status" aria-label="Loading the claim types" className="grid gap-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : list.data === undefined ? (
        <ErrorState onRetry={list.reload} />
      ) : (
        <section aria-label="Claim types">
          <ul className="grid gap-3">
            {rows.map((row) => (
              <TypeCard
                key={row.id}
                row={row}
                open={openIds.has(row.id)}
                busy={busyId === row.id}
                onToggleOpen={() => toggleOpen(row.id)}
                onChoose={setChoice}
                onMove={(target, index, direction) => void move(target, index, direction)}
              />
            ))}
          </ul>
        </section>
      )}

      <Modal
        open={choice?.kind === 'details'}
        onClose={() => setChoice(null)}
        title={choice?.kind === 'details' ? `Edit details: ${choice.row.name}` : 'Edit details'}
      >
        {choice?.kind === 'details' ? (
          <DetailsForm
            row={choice.row}
            onCancel={() => setChoice(null)}
            onSaved={(row) => saved(row, `${row.name} was updated.`)}
          />
        ) : null}
      </Modal>

      <Modal
        open={choice?.kind === 'add' || choice?.kind === 'edit'}
        onClose={() => setChoice(null)}
        title={
          choice?.kind === 'edit'
            ? `Edit item: ${choice.item.name}`
            : choice?.kind === 'add'
              ? `Add an item to ${choice.row.name}`
              : 'Checklist item'
        }
      >
        {choice?.kind === 'add' || choice?.kind === 'edit' ? (
          <ItemForm
            row={choice.row}
            item={choice.kind === 'edit' ? choice.item : undefined}
            onCancel={() => setChoice(null)}
            onSaved={(row) =>
              saved(
                row,
                choice.kind === 'edit' ? 'The item was updated.' : 'The item was added.',
                true,
              )
            }
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={toggling !== null || removing !== null}
        title={
          toggling
            ? toggling.row.isActive
              ? 'Switch off this claim type?'
              : 'Switch on this claim type?'
            : 'Remove this item?'
        }
        message={
          toggling
            ? toggling.row.isActive
              ? `Customers will no longer be able to choose ${toggling.row.name} when they start a new claim. Claims that already use it carry on as before.`
              : `Customers will be able to choose ${toggling.row.name} again when they start a new claim.`
            : removing
              ? `${removing.item.name} will no longer be asked for on ${removing.row.name} claims. Claims that already exist are not affected.`
              : ''
        }
        confirmLabel={toggling ? (toggling.row.isActive ? 'Switch off' : 'Switch on') : 'Remove'}
        tone={toggling && !toggling.row.isActive ? 'primary' : 'danger'}
        loading={busyId !== null && choice !== null}
        onConfirm={() => void confirm()}
        onCancel={() => setChoice(null)}
      />
    </div>
  );
}
