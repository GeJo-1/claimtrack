/**
 * ============================================================
 * FILE: client/src/staff/workspace/DecisionModals.tsx
 * PURPOSE: The two decision pop-ups: an officer RECOMMENDS, a supervisor gives the FINAL answer.
 * USED BY: client/src/staff/workspace/ActionsPanel.tsx
 * HOW IT WORKS (plain English): 1) recommending needs a choice (approve or decline) and a written reason,
 *    then the claim goes to a supervisor; the customer is told only that a supervisor will decide
 *    2) the supervisor sees the officer's recommendation and reason, then approves, declines or sends the
 *    claim back, with a reason staff can read 3) declining also needs a plain-words explanation FOR THE
 *    CUSTOMER, kept separate from the internal reason so internal talk never leaks 4) the same
 *    rules the server uses are checked first, and the server checks them again.
 * RELATED REQUIREMENT: Section 5.3 (recommend and decide); Goal 4 (accountability)
 * ============================================================
 */

import { useId, useState, type FormEvent } from 'react';
import {
  CUSTOMER_REASON_MAX_LENGTH,
  DECISION_REASON_MAX_LENGTH,
  recommendDecisionSchema,
  resolveDecisionSchema,
  type DecisionRecommendation,
  type DecisionResolution,
} from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { Textarea } from '@/components/Textarea';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import { fullName } from '../format';
import type { WorkspaceClaim } from '../types';
import { errorsFromApi, errorsFromIssues, type FormErrors } from './formErrors';

interface Props {
  claim: WorkspaceClaim;
  onClose: () => void;
  onDone: () => void;
}

const RECOMMENDATION_LABEL: Record<DecisionRecommendation, string> = {
  APPROVE: 'Approve the claim',
  DECLINE: 'Decline the claim',
};

const RESOLUTION_LABEL: Record<DecisionResolution, string> = {
  APPROVED: 'Approve the claim',
  DECLINED: 'Decline the claim',
  SENT_BACK: 'Send back to the officer for more work',
};

/** Shared by both pop-ups: run the request and show success or the problem. */
function useDecisionRequest(claim: WorkspaceClaim, onClose: () => void, onDone: () => void) {
  const toast = useToast();
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);

  async function send(path: string, body: unknown, success: string): Promise<void> {
    setBusy(true);
    try {
      await api.post(`/staff/claims/${claim.id}${path}`, body);
      toast.success(success);
      onDone();
      onClose();
    } catch (error) {
      const fromServer = errorsFromApi(error);
      if (Object.keys(fromServer).length > 0) setErrors(fromServer);
      else toast.error(messageFor(error));
      setBusy(false);
    }
  }

  return { errors, setErrors, busy, send };
}

// ------------------------------------------------------------
// SECTION 1: The officer's recommendation
// ------------------------------------------------------------
export function RecommendDecisionModal({ claim, onClose, onDone }: Props) {
  const formId = useId();
  const [recommendation, setRecommendation] = useState('');
  const [reason, setReason] = useState('');
  const { errors, setErrors, busy, send } = useDecisionRequest(claim, onClose, onDone);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (recommendation === '') {
      setErrors({ recommendation: 'Please choose approve or decline.' });
      return;
    }
    const body = { recommendation, reason };
    const checked = recommendDecisionSchema.safeParse(body);
    if (!checked.success) {
      setErrors(errorsFromIssues(checked.error.issues));
      return;
    }
    setErrors({});
    await send('/decisions', checked.data, 'Your recommendation was sent to a supervisor.');
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Recommend a decision"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            Send to supervisor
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
        <p className="text-ink/80">
          A supervisor makes the final decision. The customer is only told that a supervisor will
          decide.
        </p>
        <div>
          <Select
            label="Your recommendation"
            value={recommendation}
            onChange={(event) => setRecommendation(event.target.value)}
          >
            <option value="">Choose...</option>
            <option value="APPROVE">{RECOMMENDATION_LABEL.APPROVE}</option>
            <option value="DECLINE">{RECOMMENDATION_LABEL.DECLINE}</option>
          </Select>
          {errors.recommendation ? (
            <p role="alert" className="mt-1.5 text-sm font-medium text-danger">
              {errors.recommendation}
            </p>
          ) : null}
        </div>
        <Textarea
          label="Reason (staff only)"
          hint="Explain what you found. The customer does not see this."
          limit={DECISION_REASON_MAX_LENGTH}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={errors.reason}
        />
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------
// SECTION 2: The supervisor's final answer
// ------------------------------------------------------------
export function ResolveDecisionModal({ claim, onClose, onDone }: Props) {
  const formId = useId();
  const [resolution, setResolution] = useState('');
  const [reason, setReason] = useState('');
  const [customerReason, setCustomerReason] = useState('');
  const { errors, setErrors, busy, send } = useDecisionRequest(claim, onClose, onDone);

  const open = claim.decisions.find((decision) => decision.resolution === null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (resolution === '') {
      setErrors({ resolution: 'Please choose an answer.' });
      return;
    }
    const body = {
      resolution,
      reason,
      ...(resolution === 'DECLINED' ? { customerFacingReason: customerReason } : {}),
    };
    const checked = resolveDecisionSchema.safeParse(body);
    if (!checked.success) {
      setErrors(errorsFromIssues(checked.error.issues));
      return;
    }
    setErrors({});
    await send('/decisions/resolve', checked.data, 'Your decision was recorded.');
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Give the final decision"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="accent" loading={busy}>
            Record decision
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
        {open ? (
          <div className="rounded-card border border-line bg-well/60 p-4">
            <p className="ct-th">Officer's recommendation</p>
            <p className="mt-1 font-semibold">
              {RECOMMENDATION_LABEL[open.recommendation]} ({fullName(open.recommendedBy)})
            </p>
            <p className="mt-1 wrap-break-word whitespace-pre-wrap text-ink/80">
              {open.recommendationReason}
            </p>
          </div>
        ) : null}

        <div>
          <Select
            label="Your decision"
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
          >
            <option value="">Choose...</option>
            <option value="APPROVED">{RESOLUTION_LABEL.APPROVED}</option>
            <option value="DECLINED">{RESOLUTION_LABEL.DECLINED}</option>
            <option value="SENT_BACK">{RESOLUTION_LABEL.SENT_BACK}</option>
          </Select>
          {errors.resolution ? (
            <p role="alert" className="mt-1.5 text-sm font-medium text-danger">
              {errors.resolution}
            </p>
          ) : null}
        </div>

        <Textarea
          label="Reason (staff only)"
          hint="Recorded with your decision. The customer does not see this."
          limit={DECISION_REASON_MAX_LENGTH}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={errors.reason}
        />

        {resolution === 'DECLINED' ? (
          <Textarea
            label="Explanation for the customer"
            hint="Write it in plain words. The customer will read exactly this."
            limit={CUSTOMER_REASON_MAX_LENGTH}
            value={customerReason}
            onChange={(event) => setCustomerReason(event.target.value)}
            error={errors.customerFacingReason}
          />
        ) : null}
      </form>
    </Modal>
  );
}
