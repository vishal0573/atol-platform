import { INestApplication } from '@nestjs/common';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { ADMIN, BM, EXEC, bearer, createApp, login, Session } from './helpers';

describe('Notification centre (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let svc: NotificationsService;
  let exec: Session;
  let bm: Session;
  let admin: Session;
  let execId: string;
  let bmId: string;
  const api = '/api/v1';
  const sfx = Math.random().toString(36).slice(2, 8);
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    svc = app.get(NotificationsService);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    admin = await login(app, ADMIN);
    execId = (await prisma.user.findFirstOrThrow({ where: { email: EXEC.identifier } })).id;
    bmId = (await prisma.user.findFirstOrThrow({ where: { email: BM.identifier } })).id;
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { titleKey: { contains: sfx } } });
    await prisma.notificationPreference.deleteMany({
      where: { userId: { in: [execId, bmId] }, eventType: { in: ['quote.received'] } },
    });
    await app.close();
  });

  const note = (over: Record<string, unknown> = {}) => ({
    type: 'quote.received',
    titleKey: `notif.test.${sfx}.title`,
    params: { n: 1 },
    ...over,
  });

  it('notify creates one row per user (userIds and roles), best effort', async () => {
    const r = await svc.notify(
      { userIds: [execId, bmId] },
      note({ dedupeKey: `d-${sfx}-1` }) as never,
    );
    expect(r.created).toBe(2);
    expect(r.userIds.sort()).toEqual([execId, bmId].sort());
    const byRole = await svc.notify(
      { roles: ['ADMIN'] },
      note({ type: 'task.assigned', dedupeKey: `d-${sfx}-2` }) as never,
    );
    expect(byRole.created).toBeGreaterThanOrEqual(1);
    const none = await svc.notify({ userIds: [] }, note() as never);
    expect(none.created).toBe(0);
  });

  it('dedupes the same dedupeKey within the window', async () => {
    const first = await svc.notify(
      { userIds: [execId] },
      note({ dedupeKey: `d-${sfx}-3` }) as never,
    );
    const again = await svc.notify(
      { userIds: [execId] },
      note({ dedupeKey: `d-${sfx}-3` }) as never,
    );
    expect(first.created).toBe(1);
    expect(again.created).toBe(0);
  });

  it('lists only my notifications, with unread count, filters and cursor', async () => {
    const res = await http()
      .get(`${api}/me/notifications`)
      .query({ limit: 1 })
      .set(bearer(exec))
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.unreadCount).toBeGreaterThanOrEqual(2);
    expect(res.body.meta.nextCursor ?? res.body.meta.cursor).toBeTruthy();
    const q = await http()
      .get(`${api}/me/notifications`)
      .query({ q: sfx, type: 'quote.received', unread: true })
      .set(bearer(exec))
      .expect(200);
    expect(q.body.data.length).toBeGreaterThanOrEqual(1);
    const count = await http()
      .get(`${api}/me/notifications/unread-count`)
      .set(bearer(exec))
      .expect(200);
    expect(count.body.unreadCount ?? count.body.count).toBeGreaterThanOrEqual(2);
    await http().get(`${api}/me/notifications`).expect(401);
  });

  it('marks read, never touches someone else (404), read-all, and acknowledges a required item once', async () => {
    const mine = await prisma.notification.findFirstOrThrow({
      where: { userId: execId, titleKey: { contains: sfx }, readAt: null },
    });
    await http().post(`${api}/me/notifications/${mine.id}/read`).set(bearer(bm)).expect(404);
    await http().post(`${api}/me/notifications/${mine.id}/read`).set(bearer(exec)).expect(204);
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: mine.id } })).readAt,
    ).not.toBeNull();

    await svc.notify(
      { userIds: [execId] },
      note({
        type: 'escalation.raised',
        severity: 'CRITICAL',
        requiresAck: true,
        dedupeKey: `d-${sfx}-4`,
      }) as never,
    );
    const ack = await prisma.notification.findFirstOrThrow({
      where: { userId: execId, requiresAck: true, titleKey: { contains: sfx } },
    });
    await http().post(`${api}/me/notifications/${ack.id}/ack`).set(bearer(exec)).expect(204);
    await http()
      .post(`${api}/me/notifications/${ack.id}/ack`)
      .set(bearer(exec))
      .expect((r) => {
        if (r.status < 400) throw new Error('second ack should be refused');
      });

    await http().post(`${api}/me/notifications/read-all`).set(bearer(bm)).expect(204);
    expect(await prisma.notification.count({ where: { userId: bmId, readAt: null } })).toBe(0);
    await http().post(`${api}/me/notifications/read-all`).set(bearer(exec)).expect(204);
    expect(
      await prisma.notification.count({
        where: { userId: execId, readAt: null, titleKey: { contains: sfx } },
      }),
    ).toBe(0);
  });

  it('preferences: a mutable type can be muted, an immutable one cannot, muted types are not delivered (CRITICAL always is)', async () => {
    const prefs = await http()
      .get(`${api}/me/notification-preferences`)
      .set(bearer(exec))
      .expect(200);
    expect(prefs.body.data.find((p: { type: string }) => p.type === 'quote.received').mutable).toBe(
      true,
    );
    await http()
      .put(`${api}/me/notification-preferences`)
      .set(bearer(exec))
      .send({ items: [{ eventType: 'task.assigned', channel: 'INAPP', muted: true }] })
      .expect(422);
    await http()
      .put(`${api}/me/notification-preferences`)
      .set(bearer(exec))
      .send({ items: [{ eventType: 'nope', channel: 'INAPP', muted: true }] })
      .expect(422);
    await http()
      .put(`${api}/me/notification-preferences`)
      .set(bearer(exec))
      .send({ items: [{ eventType: 'quote.received', channel: 'INAPP', muted: true }] })
      .expect(204);

    const muted = await svc.notify(
      { userIds: [execId] },
      note({ dedupeKey: `d-${sfx}-5` }) as never,
    );
    expect(muted.created).toBe(0);
    const critical = await svc.notify(
      { userIds: [execId] },
      note({ severity: 'CRITICAL', dedupeKey: `d-${sfx}-6` }) as never,
    );
    expect(critical.created).toBe(1);
    await http()
      .put(`${api}/me/notification-preferences`)
      .set(bearer(exec))
      .send({ items: [{ eventType: 'quote.received', channel: 'INAPP', muted: false }] })
      .expect(204);
  });

  it('pushes notification.new with the unread count over the socket', async () => {
    await app.listen(0, '127.0.0.1');
    const url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/live`;
    const socket: Socket = io(url, {
      auth: { token: admin.accessToken },
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    try {
      await new Promise<void>((res, rej) => {
        socket.once('connect', () => res());
        socket.once('connect_error', rej);
      });
      const got = new Promise<{ unreadCount: number }>((res, rej) => {
        const t = setTimeout(() => rej(new Error('no notification.new')), 5000);
        socket.once('notification.new', (p) => {
          clearTimeout(t);
          res(p);
        });
      });
      const adminId = (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } }))
        .id;
      await svc.notify({ userIds: [adminId] }, note({ dedupeKey: `d-${sfx}-7` }) as never);
      const p = await got;
      expect(p.unreadCount).toBeGreaterThanOrEqual(1);
    } finally {
      socket.close();
    }
  });
});
