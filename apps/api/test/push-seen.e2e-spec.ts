import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { MessagingService } from '../src/modules/messaging/messaging.service';
import { followUpKey } from '../src/modules/messaging/push-follow-up.service';
import {
  ADMIN,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  drainMessaging,
  login,
} from './helpers';

/** Push seen tracking and the timed WhatsApp follow-up (M08), against real Redis, BullMQ and Postgres. */
describe('Push seen and WhatsApp follow-up (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let messaging: MessagingService;
  const sfx = Date.now().toString(36);
  const userIds: string[] = [];
  const messageIds: string[] = [];
  let vendorId: string;
  let contactId: string;
  let a: { id: string; token: string };
  let b: { id: string; token: string };

  const waitFor = async (id: string, ok: (s: string) => boolean, ms = 8_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const m = await prisma.message.findUniqueOrThrow({ where: { id } });
      if (ok(m.status) || Date.now() > end) return m;
      await new Promise((r) => setTimeout(r, 100));
    }
  };

  /** A push already SENT to `userId`, plus its waiting WhatsApp copy due after `delayMs`. */
  const pushWithCopy = async (userId: string, tag: string, delayMs: number) => {
    const push = await prisma.message.create({
      data: {
        channel: 'PUSH',
        recipientAddress: `user:${userId}`,
        status: 'SENT',
        sentAt: new Date(),
        idempotencyKey: `e2e-push-${sfx}-${tag}`,
        payload: { templateCode: 'requirement_new' },
      },
    });
    messageIds.push(push.id);
    const copy = await messaging.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: followUpKey(push.id),
      recipient: { vendorContactId: contactId },
      templateCode: 'REQ_NEW_PLACEMENT',
      payload: { followUpOf: push.id },
      delayMs,
    });
    messageIds.push(copy.messageId);
    return { push, copyId: copy.messageId };
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    messaging = app.get(MessagingService);
    const ua = await createStaffUser(app, []);
    const ub = await createStaffUser(app, []);
    userIds.push(ua.id, ub.id);
    a = { id: ua.id, token: (await login(app, ua)).accessToken };
    b = { id: ub.id, token: (await login(app, ub)).accessToken };
    const v = await prisma.vendor.create({ data: { type: 'OWNER', firm: `Seen e2e ${sfx}` } });
    vendorId = v.id;
    const c = await prisma.vendorContact.create({
      data: {
        vendorId,
        name: 'Seen Test',
        mobile: `9${(660_000_000 + Number(Date.now().toString().slice(-6))).toString().slice(-9)}`,
        waOptInAt: new Date(),
        isPrimary: true,
      },
    });
    contactId = c.id;
  });

  afterAll(async () => {
    await drainMessaging(app);
    await prisma.message.deleteMany({ where: { id: { in: messageIds } } });
    await prisma.vendorContact.deleteMany({ where: { id: contactId } });
    await prisma.vendor.delete({ where: { id: vendorId } });
    await deleteUsers(app, userIds);
    await app.close();
  });

  it('requires a signed-in user', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messages/00000000-0000-4000-8000-000000000000/seen')
      .expect(401);
  });

  it("another user cannot mark someone else's push (404), and nothing changes", async () => {
    const { push, copyId } = await pushWithCopy(a.id, 'scope', 60_000);
    await request(app.getHttpServer())
      .post(`/api/v1/messages/${push.id}/seen`)
      .set('Authorization', `Bearer ${b.token}`)
      .expect(404);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: push.id } })).status).toBe(
      'SENT',
    );
    expect((await prisma.message.findUniqueOrThrow({ where: { id: copyId } })).status).toBe(
      'QUEUED',
    );
    await messaging.cancelQueued(copyId, 'E2E_CLEANUP');
  });

  it('a non-push message id is also 404', async () => {
    const wa = await prisma.message.create({
      data: {
        channel: 'WHATSAPP',
        recipientAddress: `user:${a.id}`,
        status: 'SENT',
        idempotencyKey: `e2e-wa-${sfx}`,
      },
    });
    messageIds.push(wa.id);
    await request(app.getHttpServer())
      .post(`/api/v1/messages/${wa.id}/seen`)
      .set('Authorization', `Bearer ${a.token}`)
      .expect(404);
  });

  it('seen: push becomes READ in the log, the waiting WhatsApp copy is cancelled and never sent; repeat is a no-op', async () => {
    const { push, copyId } = await pushWithCopy(a.id, 'seen', 1_500);
    const call = () =>
      request(app.getHttpServer())
        .post(`/api/v1/messages/${push.id}/seen`)
        .set('Authorization', `Bearer ${a.token}`);
    await call().expect(204);
    await call().expect(204);

    const admin = await login(app, ADMIN);
    const logged = await request(app.getHttpServer())
      .get(`/api/v1/messages/${push.id}`)
      .set(bearer(admin))
      .expect(200);
    expect(logged.body.data?.status ?? logged.body.status).toBe('READ');
    expect(
      (await prisma.message.findUniqueOrThrow({ where: { id: push.id } })).readAt,
    ).not.toBeNull();

    await new Promise((r) => setTimeout(r, 2_500)); // past the copy's due time
    const copy = await prisma.message.findUniqueOrThrow({ where: { id: copyId } });
    expect(copy).toMatchObject({ status: 'SUPPRESSED', errorCode: 'PUSH_SEEN' });
    expect(copy.sentAt).toBeNull();
  });

  it('unseen: the WhatsApp copy is sent once when its delay is over', async () => {
    const { push, copyId } = await pushWithCopy(a.id, 'unseen', 800);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: copyId } })).status).toBe(
      'QUEUED',
    );
    const copy = await waitFor(copyId, (s) => s === 'SENT');
    expect(copy.status).toBe('SENT');
    expect(copy.attempts).toBe(1);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: push.id } })).status).toBe(
      'SENT',
    );
    // the same key can never create a second copy
    const again = await messaging.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: followUpKey(push.id),
      recipient: { vendorContactId: contactId },
      templateCode: 'REQ_NEW_PLACEMENT',
    });
    expect(again).toMatchObject({ messageId: copyId, duplicate: true });
  });
});
