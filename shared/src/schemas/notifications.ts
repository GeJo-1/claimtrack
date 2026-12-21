/**
 * ============================================================
 * FILE: shared/src/schemas/notifications.ts
 * PURPOSE: The rules for the notification address parameter.
 * USED BY: server/src/routes/notifications.ts.
 * HOW IT WORKS (plain English): the id in the web address must be a short, non-empty piece of
 *   text. Anything else is refused with a 400 before the database is touched.
 * RELATED REQUIREMENT: Section 5.1 (validate every input on the server)
 * ============================================================
 */

import { z } from 'zod';

export const notificationIdParamsSchema = z.object({
  id: z.string().min(1).max(64),
});
