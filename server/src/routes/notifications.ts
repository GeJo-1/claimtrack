/**
 * ============================================================
 * FILE: server/src/routes/notifications.ts
 * PURPOSE: A signed-in person's own notifications: list them, count the unread, mark as read.
 * USED BY: server/src/app.ts (mounted at /api/notifications).
 * HOW IT WORKING (plain English): 1) every route needs a signed-in user 2) every query is limited to
 *   THAT user's own notifications, so nobody can read or change anyone else's 3) marking
 *   someone else's notification answers "not found" and changes nothing 4) marking an
 *   already-read notification is harmless and keeps its first read time. Reading notifications
 *   is not audited, because it changes nothing about a claim.
 * RELATED REQUIREMENT: Goal 1 (traceability, customers are told what changed); Section 5.2 (ownership)
 * ============================================================
 */

import { notificationIdParamsSchema } from '@claimtrack/shared';
import { Router } from 'express';
import { prisma } from '../db/prisma';
import { notFound } from '../errors/AppError';
import { asyncHandler } from '../middleware/asyncHandler';
import { requireUser } from '../middleware/authorize';
import { parseOrThrow } from '../middleware/validate';

export const notificationsRouter = Router();

// ------------------------------------------------------------
// SECTION 1: What each notification contains, and helpers
// ------------------------------------------------------------
const LIST_LIMIT = 50; // the newest 50; older ones are not needed for the demo

const NOTIFICATION_SELECT = {
  id: true,
  claimId: true,
  type: true,
  title: true,
  body: true,
  readAt: true,
  createdAt: true,
  claim: { select: { reference: true } },
} as const;

/** Takes a user id; returns how many of their notifications are still unread. */
async function unreadCountFor(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

// ------------------------------------------------------------
// SECTION 2: Reading
// ------------------------------------------------------------
notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        select: NOTIFICATION_SELECT,
        orderBy: { createdAt: 'desc' },
        take: LIST_LIMIT,
      }),
      unreadCountFor(user.id),
    ]);

    // Flatten the claim to just its reference number.
    const notifications = rows.map(({ claim, ...rest }) => ({
      ...rest,
      claimReference: claim?.reference ?? null,
    }));
    res.json({ notifications, unreadCount });
  }),
);

/** A very small reply, so the header bell can ask often and cheaply. */
notificationsRouter.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    res.json({ unreadCount: await unreadCountFor(user.id) });
  }),
);

// ------------------------------------------------------------
// SECTION 3: Marking as read
// ------------------------------------------------------------
notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    await prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ unreadCount: await unreadCountFor(user.id) });
  }),
);

notificationsRouter.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parseOrThrow(notificationIdParamsSchema, req.params);

    // The ownership rule is part of the query: someone else's notification comes back empty.
    const mine = await prisma.notification.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!mine) throw notFound('We could not find that notification.');

    // Only unread ones are touched, so the FIRST read time is kept.
    await prisma.notification.updateMany({
      where: { id, userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ unreadCount: await unreadCountFor(user.id) });
  }),
);
