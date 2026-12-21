/**
 * ============================================================
 * FILE: client/src/notifications/types.ts
 * PURPOSE: The shape of one notification as the server sends it.
 * USED BY: the notifications page.
 * HOW IT WORKS (plain English): a description only, with no code that runs.
 * RELATED REQUIREMENT: Goal 1 (traceability)
 * ============================================================
 */

export type NotificationItem = {
  id: string;
  claimId: string | null;
  claimReference: string | null;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
};
