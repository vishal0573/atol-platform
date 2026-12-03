import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { MessagingService } from '../src/modules/messaging/messaging.service';
import { ProviderRegistry } from '../src/modules/messaging/providers/provider.registry';
import { ProviderError } from '../src/modules/messaging/messaging.types';
import { createApp } from './helpers';

/** Real Redis + BullMQ worker inside the API process (WORKERS_ENABLED defaults on outside production). */
describe('Messaging queue (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let svc: MessagingService;
  const sfx = Date.now().toString(36);
  const made: string[] = [];
  const contactIds: string[] = [];
  let vendorId: string;

  const waitFor = async (id: string, ok: (s: string) => boolean, ms = 10_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const m = await prisma.message.findUniqueOrThrow({ where: { id } });
      if (ok(m.status) || Date.now() > end) return m;
      await new Promise((r) => setTimeout(r, 100));
    }
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    svc = app.get(MessagingService);
    const v = await prisma.vendor.create({ data: { type: 'OWNER', firm: `Msg e2e ${sfx}` } });
    vendorId = v.id;
  });

  afterAll(async () => {
    await prisma.message.deleteMany({ where: { id: { in: made } } });
    await prisma.vendorContact.deleteMany({ where: { id: { in: contactIds } } });
    await prisma.vendor.delete({ where: { id: vendorId } });
    await app.close();
  });

  const contact = async (n: number, consent: boolean) => {
    const c = await prisma.vendorContact.create({
      data: {
        vendorId,
        name: 'Msg Test',
        mobile: `9${(770_000_000 + n * 7 + Number(Date.now().toString().slice(-5))).toString().slice(-9)}`,
        waOptInAt: consent ? new Date() : null,
        isPrimary: n === 1,
      },
    });
    contactIds.push(c.id);
    return c;
  };

  it('sends the first message within 10 seconds (log provider records it on the message row)', async () => {
    const c = await contact(1, true);
    const t0 = Date.now();
    const r = await svc.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: `e2e-${sfx}-a`,
      recipient: { vendorContactId: c.id },
      templateCode: 'REQ_NEW_PLACEMENT',
      payload: { route: 'Mumbai - Delhi' },
      entityType: 'Placement',
    });
    made.push(r.messageId);
    expect(r).toMatchObject({ status: 'QUEUED', duplicate: false });
    const m = await waitFor(r.messageId, (s) => s === 'SENT');
    expect(m.status).toBe('SENT');
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(m.providerMsgId).toBe(`log_${m.id}`);
    expect(m.attempts).toBe(1);
    expect(m.recipientAddress).toBe(c.mobile);
    expect(m.language).toBe('HI'); // vendor language default
  });

  it('is idempotent on the key: no second message, no second send', async () => {
    const c = await contact(2, true);
    const input = {
      channel: 'SMS' as const,
      idempotencyKey: `e2e-${sfx}-b`,
      recipient: { vendorContactId: c.id },
    };
    const a = await svc.enqueue(input);
    const b = await svc.enqueue(input);
    made.push(a.messageId);
    expect(b).toMatchObject({ messageId: a.messageId, duplicate: true });
    expect((await waitFor(a.messageId, (s) => s === 'SENT')).attempts).toBe(1);
    expect(await prisma.message.count({ where: { idempotencyKey: input.idempotencyKey } })).toBe(1);
  });

  it('never messages a contact without consent (SUPPRESSED, nothing sent)', async () => {
    const c = await contact(3, false);
    const r = await svc.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: `e2e-${sfx}-c`,
      recipient: { vendorContactId: c.id },
    });
    made.push(r.messageId);
    expect(r.status).toBe('SUPPRESSED');
    const m = await prisma.message.findUniqueOrThrow({ where: { id: r.messageId } });
    expect(m).toMatchObject({ status: 'SUPPRESSED', errorCode: 'NO_CONSENT', attempts: 0 });
  });

  it('retries with backoff after transient provider errors, then succeeds', async () => {
    const c = await contact(4, true);
    const registry = app.get(ProviderRegistry);
    let calls = 0;
    const spy = jest.spyOn(registry, 'for').mockImplementation(() => ({
      name: 'flaky',
      send: () => {
        calls += 1;
        return calls < 3
          ? Promise.reject(new Error('gateway timeout'))
          : Promise.resolve({ providerMsgId: 'flaky-ok' });
      },
    }));
    try {
      const r = await svc.enqueue({
        channel: 'SMS',
        idempotencyKey: `e2e-${sfx}-d`,
        recipient: { vendorContactId: c.id },
      });
      made.push(r.messageId);
      const m = await waitFor(r.messageId, (s) => s === 'SENT');
      expect(m).toMatchObject({ status: 'SENT', providerMsgId: 'flaky-ok', attempts: 3 });
    } finally {
      spy.mockRestore();
    }
  });

  it('fails permanent provider errors at once without retrying', async () => {
    const c = await contact(5, true);
    const registry = app.get(ProviderRegistry);
    let calls = 0;
    const spy = jest.spyOn(registry, 'for').mockImplementation(() => ({
      name: 'bad',
      send: () => {
        calls += 1;
        return Promise.reject(new ProviderError('INVALID_NUMBER', 'not on WhatsApp', false));
      },
    }));
    try {
      const r = await svc.enqueue({
        channel: 'WHATSAPP',
        idempotencyKey: `e2e-${sfx}-e`,
        recipient: { vendorContactId: c.id },
      });
      made.push(r.messageId);
      const m = await waitFor(r.messageId, (s) => s === 'FAILED');
      expect(m).toMatchObject({ status: 'FAILED', errorCode: 'INVALID_NUMBER', attempts: 1 });
      await new Promise((r2) => setTimeout(r2, 800));
      expect(calls).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
});
