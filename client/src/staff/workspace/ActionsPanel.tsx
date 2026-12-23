/**
 * ============================================================
 * FILE: client/src/staff/workspace/ActionsPanel.tsx
 * PURPOSE: The "What would you like to do?" panel: change status, ask for information, recommend or decide.
 * USED BY: client/src/pages/StaffClaimPage.tsx
 * HOW IT WORKS (plain English): 1) the server already worked out what THIS person may do with THIS claim
 *   (the "actions" it sent), so the panel only shows controls that will work 2) the status control
 *   lists the next allowed statuses and asks "are you sure?" first, because the customer is told
 *   3) the other buttons open the request-information, recommend and final-decision pop-ups
 *   4) when nothing is allowed, the panel says why in plain words instead of showing a dead end.
 * RELATED REQUIREMENT: Section 5.2 (permissions); Section 5.3 (claim workspace); Goal 4 (accountability)
 * ============================================================
 */

import { useState } from 'react';
import { CLAIM_STATUS_LABELS, type ClaimStatus } from '@claimtrack/shared';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Select } from '@/components/Select';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';
import type { WorkspaceClaim } from '../types';
import { RecommendDecisionModal, ResolveDecisionModal } from './DecisionModals';
import { Panel } from './Panel';
import { RequestInformationModal } from './RequestInformationModal';

type Dialog = 'info' | 'recommend' | 'resolve' | null;

/** Why nothing can be done, in words a person understands. */
function whyNothing(claim: WorkspaceClaim): string {
  if (claim.status === 'DECLINED' || claim.status === 'CLOSED')
    return 'This claim is finished. No further changes can be made.';
  if (claim.status === 'DECISION_PENDING')
    return 'This claim is waiting for a supervisor to decide.';
  if (!claim.actions.canWork && claim.assignedOfficer === null)
    return 'Nobody is handling this claim yet. Take it to start work.';
  if (!claim.actions.canWork)
    return 'Only the officer handling this claim, or a supervisor, can make changes.';
  return 'There is nothing to do on this claim right now.';
}

export function ActionsPanel({
  claim,
  onChanged,
}: {
  claim: WorkspaceClaim;
  onChanged: () => void;
}) {
  const toast = useToast();
  const { actions } = claim;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [next, setNext] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const nextStatus = actions.nextStatuses.find((status) => status === next);
  const anything =
    actions.nextStatuses.length > 0 ||
    actions.canRequestInformation ||
    actions.canRecommend ||
    actions.canResolveDecision;

  async function changeStatus(toStatus: ClaimStatus): Promise<void> {
    setSaving(true);
    try {
      await api.post(`/staff/claims/${claim.id}/status`, { toStatus });
      toast.success(`The claim is now "${CLAIM_STATUS_LABELS[toStatus]}".`);
      setNext('');
      onChanged();
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setSaving(false);
      setConfirming(false);
    }
  }

  return (
    <Panel id="actions" eyebrow="Your move" title="Actions">
      {anything ? (
        <div className="grid gap-5">
          {actions.nextStatuses.length > 0 ? (
            <div className="grid gap-3">
              <Select
                label="Move this claim to"
                value={next}
                onChange={(event) => setNext(event.target.value)}
              >
                <option value="">Choose a status...</option>
                {actions.nextStatuses.map((status) => (
                  <option key={status} value={status}>
                    {CLAIM_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
              <Button
                variant="secondary"
                disabled={nextStatus === undefined}
                onClick={() => setConfirming(true)}
              >
                Update status
              </Button>
            </div>
          ) : null}

          <div className="grid gap-3">
            {actions.canRequestInformation ? (
              <Button variant="secondary" icon="chat" onClick={() => setDialog('info')}>
                Ask the customer for information
              </Button>
            ) : null}
            {actions.canRecommend ? (
              <Button icon="clipboard" onClick={() => setDialog('recommend')}>
                Recommend a decision
              </Button>
            ) : null}
            {actions.canResolveDecision ? (
              <Button variant="accent" icon="seal" onClick={() => setDialog('resolve')}>
                Give the final decision
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-ink/80">{whyNothing(claim)}</p>
      )}

      <ConfirmDialog
        open={confirming && nextStatus !== undefined}
        title="Change the claim's status?"
        message={`The claim will move to "${nextStatus ? CLAIM_STATUS_LABELS[nextStatus] : ''}". The customer will see the change on their claim and receive a notification.`}
        confirmLabel="Change status"
        loading={saving}
        onConfirm={() => {
          if (nextStatus) void changeStatus(nextStatus);
        }}
        onCancel={() => setConfirming(false)}
      />

      {dialog === 'info' ? (
        <RequestInformationModal claim={claim} onClose={() => setDialog(null)} onDone={onChanged} />
      ) : null}
      {dialog === 'recommend' ? (
        <RecommendDecisionModal claim={claim} onClose={() => setDialog(null)} onDone={onChanged} />
      ) : null}
      {dialog === 'resolve' ? (
        <ResolveDecisionModal claim={claim} onClose={() => setDialog(null)} onDone={onChanged} />
      ) : null}
    </Panel>
  );
}
