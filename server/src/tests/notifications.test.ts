/**
 * ============================================================
 * FILE: server/src/tests/notifications.test.ts
 * PURPOSE: Proves notifications are private: you see and change only your own.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): registers two brand-new customers and gives each some
 *   notifications directly in the test database. It checks the list and unread count, that marking
 *   as read works and is harmless to repeat, that one customer cannot touch the other's, and that
 *   a forged request without the CSRF token is refused.
 * RELATED REQUIREMENT: Goal 1; Section 5.2 (ownership); Section 9 (tests)
 * ============================================================
 */

import { CSRF_HEADER_NAME } from '@claimtrack/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, DEMO_PASSWORD, errorCode, prisma, type Session } from './helpers';

type Person = { session: Session; userId: string };

/** Registers a brand-new customer (so demo data is never disturbed). */
async function registerCustomer(label: string): Promise<Person> {
  const email = `${label}.${Date.now()}@claimtrack.demo`;
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    firstName: 'Notify',
    lastName: 'Tester',
    email,
    phone: '024 555 0102',
    password: DEMO_PASSWORD,
    confirmPassword: DEMO_PASSWORD,
    acceptPrivacyNotice: true,
  });
  if (res.status !== 201) throw new Error(`Could not register ${label} (status ${res.status}).`);
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return { session: { agent, csrfToken: res.body.csrfToken as string }, userId: user.id };
}

/** Puts one notification straight into the database. */
function seed(userId: string, title: string, minutesAgo: number, read = false) {
  return prisma.notification.create({
    data: {
      userId,
      type: 'STATUS_CHANGED',
      title,
      body: `${title}: details`,
      createdAt: new Date(Date.now() - minutesAgo * 60_000),
      readAt: read ? new Date() : null,
    },
  });
}

const post = (s: Session, url: string) =>
  s.agent.post(url).set(CSRF_HEADER_NAME, s.csrfToken).send({});

let me: Person;
let other: Person;
let newestId = '';
let middleId = '';
let otherId = '';

beforeAll(async () => {
  me = await registerCustomer('notify.me');
  other = await registerCustomer('notify.other');
  await seed(me.userId, 'Oldest (already read)', 30, true);
  middleId = (await seed(me.userId, 'Middle', 20)).id;
  newestId = (await seed(me.userId, 'Newest', 10)).id;
  otherId = (await seed(other.userId, 'Belongs to someone else', 5)).id;
});

describe('reading notifications', () => {
  it('needs a signed-in user', async () => {
    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).get('/api/notifications/unread-count')).status).toBe(401);
  });

  it('lists only my own, newest first, with the unread count', async () => {
    const res = await me.session.agent.get('/api/notifications');
    expect(res.status).toBe(200);
    const titles = (res.body.notifications as { title: string }[]).map((n) => n.title);
    expect(titles).toEqual(['Newest', 'Middle', 'Oldest (already read)']);
    expect(res.body.unreadCount).toBe(2);
  });

  it('gives a cheap unread count for the header bell', async () => {
    const res = await me.session.agent.get('/api/notifications/unread-count');
    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(2);
  });
});

describe('marking as read', () => {
  it('refuses a forged request that has no CSRF token', async () => {
    const res = await me.session.agent.post(`/api/notifications/${newestId}/read`).send({});
    expect(res.status).toBe(403);
    expect(errorCode(res.body)).toBe('CSRF_FAILED');
  });

  it("will not touch someone else's notification, and it stays unread", async () => {
    const res = await post(me.session, `/api/notifications/${otherId}/read`);
    expect(res.status).toBe(404);
    expect(errorCode(res.body)).toBe('NOT_FOUND');
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: otherId } })).readAt,
    ).toBeNull();
  });

  it('marks one as read and reports the new unread count', async () => {
    const res = await post(me.session, `/api/notifications/${newestId}/read`);
    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(1);
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: newestId } })).readAt,
    ).not.toBeNull();
  });

  it('is harmless to repeat and keeps the first read time', async () => {
    const before = (await prisma.notification.findUniqueOrThrow({ where: { id: newestId } }))
      .readAt;
    const res = await post(me.session, `/api/notifications/${newestId}/read`);
    expect(res.status).toBe(200);
    const after = (await prisma.notification.findUniqueOrThrow({ where: { id: newestId } })).readAt;
    expect(after?.getTime()).toBe(before?.getTime());
  });

  it("marks all of mine as read without touching anyone else's", async () => {
    const res = await post(me.session, '/api/notifications/read-all');
    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(0);
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: middleId } })).readAt,
    ).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId: other.userId, readAt: null } })).toBe(
      1,
    );
  });
});
