/**
 * ============================================================
 * FILE: client/src/staff/TakeButton.tsx
 * PURPOSE: The "Take" button that gives an unassigned claim to the signed-in officer.
 * USED BY: the staff queue and the work dashboard.
 * HOW IT WORKS (plain English): 1) asks the server to assign the claim to the signed-in person
 *   2) the server refuses if someone else was quicker, and the message says who has it 3) either way
 *   the list is refreshed straight afterwards, so it always shows the real situation 4) the
 *   button spells out the claim for screen readers ("Take CLM-2026-000051").
 * RELATED REQUIREMENT: Section 5.3 ("assign to me" for unassigned claims)
 * ============================================================
 */

import { useState } from 'react';
import { Button } from '@/components/Button';
import { useToast } from '@/components/Toast';
import { api, messageFor } from '@/lib/api';

interface TakeButtonProps {
  claimId: string;
  /** The claim's reference, used for the screen-reader name. */
  reference: string | null;
  /** Called after the attempt (success or refusal) so the list can refresh. */
  onDone: () => void;
}

export function TakeButton({ claimId, reference, onDone }: TakeButtonProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function take(): Promise<void> {
    setBusy(true);
    try {
      await api.post(`/staff/claims/${claimId}/take`, {});
      toast.success('The claim is now yours.');
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Button
      variant="primary"
      loading={busy}
      aria-label={`Take ${reference ?? 'this claim'}`}
      onClick={() => {
        void take();
      }}
    >
      Take
    </Button>
  );
}
