/**
 * ============================================================
 * FILE: client/src/staff/workspace/RequestInformationModal.tsx
 * PURPOSE: The pop-up where an officer asks the customer for more information.
 * USED BY: client/src/staff/workspace/ActionsPanel.tsx
 * HOW IT WORKS (plain English): 1) a message box explains what is needed 2) the officer picks the
 *   items: the required documents still missing appear as one-tap choices, and anything else can be
 *   typed and added 3) an optional "reply by" date (today up to 60 days ahead) 4) the same rules the
 *   server uses are checked first, so mistakes are explained next to the right box without waiting
 *   5) on success the claim moves to "Information requested" and the customer is told.
 * RELATED REQUIREMENT: Section 5.3 (request information); Goal 1 (traceability)
 * ============================================================
 */

import { useId, useState, type FormEvent } from 'react';
import {
  checkReplyByDate,
  INFO_ITEM_MAX_LENGTH,
  INFO_ITEMS_MAX,
  INFO_MESSAGE_MAX_LENGTH,
  requestInformationSchema,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { DatePicker } from '@/components/DatePicker';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Modal } from '@/components/Modal';
import { Textarea } from '@/components/Textarea';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { addDays, isoOfLocalDate } from '@/lib/calendar';
import { cn } from '@/lib/cn';
import type { WorkspaceClaim } from '../types';
import { errorsFromApi, errorsFromIssues, type FormErrors } from './formErrors';

interface Props {
  claim: WorkspaceClaim;
  onClose: () => void;
  /** Called after the request was sent, so the page can reload. */
  onDone: () => void;
}

export function RequestInformationModal({ claim, onClose, onDone }: Props) {
  const toast = useToast();
  const formId = useId();
  const [message, setMessage] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [replyBy, setReplyBy] = useState('');
  // The calendar offers today up to 60 days ahead (read once, when the dialog opens).
  const [replyLimits] = useState(() => {
    const today = isoOfLocalDate(new Date());
    return { min: today, max: addDays(today, 60) };
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);

  const missing = claim.checklist.items
    .filter((item) => item.isRequired && item.fileCount === 0)
    .map((item) => item.name);

  const has = (name: string): boolean =>
    items.some((item) => item.toLowerCase() === name.toLowerCase());
  const toggle = (name: string): void =>
    setItems((current) =>
      has(name)
        ? current.filter((item) => item.toLowerCase() !== name.toLowerCase())
        : [...current, name],
    );

  function addCustom(): void {
    const text = custom.trim();
    if (text === '') return;
    if (!has(text)) setItems((current) => [...current, text]);
    setCustom('');
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const body = {
      message,
      requestedItems: items,
      ...(replyBy ? { replyByDate: replyBy } : {}),
    };
    const checked = requestInformationSchema.safeParse(body);
    const found = checked.success ? {} : errorsFromIssues(checked.error.issues);
    if (replyBy) {
      const dateProblem = checkReplyByDate(replyBy);
      if (dateProblem) found.replyByDate = dateProblem;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await api.post(`/staff/claims/${claim.id}/information-requests`, body);
      toast.success('The customer has been asked for the information.');
      onDone();
      onClose();
    } catch (error) {
      const fromServer = errorsFromApi(error);
      if (Object.keys(fromServer).length > 0) setErrors(fromServer);
      else toast.error(messageFor(error));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Ask the customer for information"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            Send request
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
        className="grid gap-5 pb-2"
      >
        <Textarea
          label="What do you need, and why?"
          hint="The customer reads this exactly as you write it."
          limit={INFO_MESSAGE_MAX_LENGTH}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          error={errors.message}
        />

        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-semibold">Items needed</legend>

          {missing.length > 0 ? (
            <div>
              <p className="mb-2 text-sm text-ink/70">Required documents still missing:</p>
              <div className="flex flex-wrap gap-2">
                {missing.map((name) => (
                  <Button
                    key={name}
                    variant={has(name) ? 'primary' : 'secondary'}
                    aria-pressed={has(name)}
                    onClick={() => toggle(name)}
                  >
                    {name}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex items-end gap-2">
            <Input
              className="flex-1"
              label="Add another item"
              value={custom}
              maxLength={INFO_ITEM_MAX_LENGTH}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addCustom();
                }
              }}
            />
            <Button variant="secondary" onClick={addCustom}>
              Add
            </Button>
          </div>

          {items.length > 0 ? (
            <ul aria-label="Items you are asking for" className="flex flex-wrap gap-2">
              {items.map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-well py-1 pr-1 pl-3 text-sm font-medium"
                >
                  <span className="wrap-break-word">{item}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() => toggle(item)}
                    className="ct-iconbtn grid size-7 place-items-center"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <p
            className={cn(
              'text-sm',
              errors.requestedItems ? 'font-medium text-danger' : 'text-ink/70',
            )}
          >
            {errors.requestedItems ?? `Up to ${INFO_ITEMS_MAX} items.`}
          </p>
        </fieldset>

        <DatePicker
          label="Reply by (optional)"
          hint="Choose a date within the next 60 days."
          min={replyLimits.min}
          max={replyLimits.max}
          value={replyBy}
          onChange={setReplyBy}
          error={errors.replyByDate}
        />
      </form>
    </Modal>
  );
}
