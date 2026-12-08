import './wa-env'; // must stay first: sets the WhatsApp env before AppModule is imported
import { createHash } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AppException } from '../src/common/exceptions/app.exception';
import { RedisService } from '../src/common/redis/redis.service';
import { CostService } from '../src/modules/whatsapp/cost.service';
import { SettingsService } from '../src/modules/config/settings.service';
import { MessagingService } from '../src/modules/messaging/messaging.service';
import { QuotesService } from '../src/modules/quotes/quotes.service';
import {
  ADMIN,
  BM,
  EXEC,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
  Session,
} from './helpers';
import { WA } from './wa-env';
import {
  decryptFlowResponse,
  encryptFlowRequest,
  FakeGraph,
  signed,
  waitUntil,
  waPayload,
} from './wa-helpers';

describe('WhatsApp centre (e2e, fake Graph API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let messaging: MessagingService;
  let quotes: QuotesService;
  let admin: Session;
  let bm: Session;
  const fake = new FakeGraph();
  const sfx = Date.now().toString(36);
  const api = '/api/v1';
  const http = () => request(app.getHttpServer());
  const digits = (n: number) =>
    `91${(7_000_000_000 + Number(Date.now().toString().slice(-8)) * 3 + n).toString().slice(0, 10)}`;

  // fixtures
  const vendorIds: string[] = [];
  const contactIds: string[] = [];
  const placementIds: string[] = [];
  const messageIds: string[] = [];
  const phones: string[] = [];
  let vA: { vendorId: string; contactId: string; phone: string };
  let vB: { vendorId: string; contactId: string; phone: string };
  let vD: { vendorId: string; contactId: string; phone: string };
  let p1: { id: string; branchId: string; ownerId: string };
  let p2: { id: string };
  let otherBranchId: string;
  const tplApproved = `e2e_ok_${sfx}`;
  const tplDraft = `e2e_draft_${sfx}`;

  const mkVendor = async (n: number, consent = true) => {
    const v = await prisma.vendor.create({
      data: {
        type: 'OWNER',
        firm: `WA e2e ${n} ${sfx}`,
        language: 'EN',
        onboardingBranchId: p1.branchId,
      },
    });
    const phone = digits(n);
    const c = await prisma.vendorContact.create({
      data: {
        vendorId: v.id,
        name: `WA Test ${n}`,
        mobile: phone,
        whatsapp: phone,
        isPrimary: true,
        waOptInAt: consent ? new Date() : null,
      },
    });
    vendorIds.push(v.id);
    contactIds.push(c.id);
    phones.push(phone);
    return { vendorId: v.id, contactId: c.id, phone };
  };

  const mkPlacement = async (tag: string) => {
    const base = await prisma.placement.findFirstOrThrow({
      where: { branchId: p1.branchId },
      orderBy: { createdAt: 'asc' },
    });
    const p = await prisma.placement.create({
      data: {
        number: `E2E-${sfx}-${tag}`.slice(0, 20),
        clientId: base.clientId,
        branchId: base.branchId,
        ownerId: base.ownerId,
        routeId: base.routeId,
        vehicleTypeId: base.vehicleTypeId,
        qtyRequired: 2,
        status: 'POSTED',
        loadingAt: new Date(Date.now() + 86_400_000),
        deadlineAt: new Date(Date.now() + 3_600_000),
        quoteDeadlineAt: new Date(Date.now() + 3_600_000),
      },
    });
    placementIds.push(p.id);
    return p;
  };

  const recipient = (placementId: string, vendorId: string) =>
    prisma.requirementRecipient.create({
      data: { placementId, kind: 'VENDOR', vendorId, channel: 'WHATSAPP' },
    });

  /** POST a signed webhook body. */
  const webhook = (body: unknown, opts: { signature?: string | null } = {}) => {
    const { raw, signature } = signed(body);
    const r = http().post(`${api}/webhooks/whatsapp`).set('Content-Type', 'application/json');
    const sig = opts.signature === undefined ? signature : opts.signature;
    if (sig) r.set('X-Hub-Signature-256', sig);
    return r.send(raw);
  };

  const inboundText = (
    phone: string,
    text: string,
    id = `wamid.IN_${sfx}_${Math.random().toString(36).slice(2, 8)}`,
  ) =>
    waPayload({
      contacts: [{ wa_id: phone, profile: { name: 'Test Vendor' } }],
      messages: [
        {
          id,
          from: phone,
          timestamp: String(Math.floor(Date.now() / 1000)),
          type: 'text',
          text: { body: text },
        },
      ],
    });

  const convOf = (phone: string) =>
    prisma.waConversation.findUnique({
      where: {
        phoneNumberId_contactPhone: { phoneNumberId: WA.phoneNumberId, contactPhone: phone },
      },
    });

  const waitMessage = (id: string, ok: (s: string) => boolean, ms = 8000) =>
    waitUntil(async () => {
      const m = await prisma.message.findUniqueOrThrow({ where: { id } });
      return ok(m.status) ? m : false;
    }, ms);

  const send = async (
    phone: string,
    contactId: string,
    templateCode: string,
    key: string,
    vars: Record<string, string> = { name: 'Ramesh', route: 'Mumbai - Pune' },
  ) => {
    const r = await messaging.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: `e2e-${sfx}-${key}`,
      recipient: { vendorContactId: contactId },
      templateCode,
      language: 'EN',
      payload: { vars },
      entityType: 'Placement',
      entityId: p1.id,
    });
    messageIds.push(r.messageId);
    return r;
  };

  beforeAll(async () => {
    await fake.start();
    app = await createApp();
    prisma = app.get(PrismaService);
    messaging = app.get(MessagingService);
    quotes = app.get(QuotesService, { strict: false });
    admin = await login(app, ADMIN);
    bm = await login(app, BM);
    // the Branch Manager's own branch: other specs seed backdated placements in other branches
    const bmBranchId = (
      await prisma.user.findFirstOrThrow({
        where: { email: BM.identifier },
        select: { employee: { select: { homeBranchId: true } } },
      })
    ).employee?.homeBranchId as string;
    const first = await prisma.placement.findFirstOrThrow({
      where: { branchId: bmBranchId },
      orderBy: { createdAt: 'asc' },
    });
    p1 = { id: '', branchId: first.branchId, ownerId: first.ownerId };
    otherBranchId = (
      await prisma.branch.findFirstOrThrow({ where: { id: { not: first.branchId } } })
    ).id;
    const placement1 = await mkPlacement('1');
    p1 = { id: placement1.id, branchId: placement1.branchId, ownerId: placement1.ownerId };
    p2 = await mkPlacement('2');
    vA = await mkVendor(1);
    vB = await mkVendor(2);
    vD = await mkVendor(3);
    await recipient(p1.id, vA.vendorId);
    await recipient(p1.id, vB.vendorId);
    await recipient(p2.id, vB.vendorId);
    await recipient(p1.id, vD.vendorId);
    await prisma.messageTemplate.create({
      data: {
        code: tplApproved,
        language: 'EN',
        category: 'UTILITY',
        body: 'Hello {{name}}, route {{route}}',
        variables: ['name', 'route'],
        waTemplateName: `atol_${tplApproved}_en`,
        providerStatus: 'APPROVED',
      },
    });
    await prisma.messageTemplate.create({
      data: {
        code: tplDraft,
        language: 'EN',
        category: 'UTILITY',
        body: 'Draft {{name}}',
        variables: ['name'],
        waTemplateName: `atol_${tplDraft}_en`,
        providerStatus: 'DRAFT',
      },
    });
    const redis = app.get(RedisService);
    await redis.cache.del('wa:budget:gate');
    const keys = await redis.cache.keys('wa:budget:alert:*');
    if (keys.length) await redis.cache.del(...keys);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await prisma.waConversation.deleteMany({ where: { contactPhone: { in: phones } } });
    await prisma.waConversation.deleteMany({ where: { phoneNumberId: `other-${sfx}` } });
    await prisma.message.deleteMany({
      where: {
        OR: [
          { id: { in: messageIds } },
          { recipientVendorContactId: { in: contactIds } },
          { entityId: { in: placementIds } },
        ],
      },
    });
    await prisma.quoteToken.deleteMany({ where: { vendorId: { in: vendorIds } } });
    await prisma.requirementRecipient.deleteMany({ where: { vendorId: { in: vendorIds } } });
    await prisma.placement.deleteMany({ where: { id: { in: placementIds } } });
    await prisma.messageTemplate.deleteMany({ where: { code: { contains: sfx } } });
    await prisma.quickReply.deleteMany({ where: { code: { contains: sfx.slice(-6) } } });
    await prisma.vendorContact.deleteMany({ where: { id: { in: contactIds } } });
    await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
    await prisma.notification.deleteMany({ where: { type: { startsWith: 'wa.' } } });
    await app.close();
    await fake.stop();
  });

  // ------------------------------------------------------------------ webhook handshake and signature
  describe('webhook security (ATOL-422)', () => {
    it('echoes hub.challenge only for the right verify token', async () => {
      const ok = await http()
        .get(`${api}/webhooks/whatsapp`)
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': WA.verifyToken,
          'hub.challenge': '12345',
        })
        .expect(200);
      expect(ok.text).toBe('12345');
      await http()
        .get(`${api}/webhooks/whatsapp`)
        .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '12345' })
        .expect(403);
      await http()
        .get(`${api}/webhooks/whatsapp`)
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': `${WA.verifyToken}x`,
          'hub.challenge': '12345',
        })
        .expect(403);
    });

    it('rejects a missing or wrong signature (401) and stores nothing from it', async () => {
      const body = inboundText(vA.phone, 'forged');
      const bad = await webhook(body, { signature: 'sha256=' + '0'.repeat(64) }).expect(401);
      expect(bad.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');
      await webhook(body, { signature: null }).expect(401);
      await new Promise((r) => setTimeout(r, 500));
      expect(await prisma.waMessage.count({ where: { body: 'forged' } })).toBe(0);
      const rejected = await prisma.webhookEvent.findFirst({
        where: { signatureValid: false },
        orderBy: { receivedAt: 'desc' },
      });
      expect(rejected?.status).toBe('REJECTED');
    });
  });

  // ------------------------------------------------------------------ sending
  describe('template send (ATOL-421)', () => {
    it('sends an approved template with the variables, to a consenting vendor', async () => {
      const before = fake.sent().length;
      const r = await send(vA.phone, vA.contactId, tplApproved, 'ok');
      const m = await waitMessage(r.messageId, (s) => s === 'SENT');
      expect(m.providerMsgId).toMatch(/^wamid\./);
      expect(m.branchId).toBe(p1.branchId); // cost is attributed to the requirement's branch
      const call = fake.sent()[before];
      expect(call?.body).toMatchObject({
        messaging_product: 'whatsapp',
        to: vA.phone,
        type: 'template',
        template: { name: `atol_${tplApproved}_en`, language: { code: 'en' } },
      });
      expect(call?.body.template.components[0].parameters).toEqual([
        { type: 'text', text: 'Ramesh' },
        { type: 'text', text: 'Mumbai - Pune' },
      ]);
    });

    it('blocks a template that is not APPROVED (nothing leaves, failure logged)', async () => {
      const before = fake.sent().length;
      const r = await send(vA.phone, vA.contactId, tplDraft, 'draft', { name: 'x' });
      const m = await waitMessage(r.messageId, (s) => s === 'FAILED');
      expect(m.errorCode).toBe('TEMPLATE_NOT_APPROVED');
      expect(fake.sent().length).toBe(before);
    });

    it('blocks a send with a missing variable and alerts the administrators', async () => {
      const before = fake.sent().length;
      const r = await send(vA.phone, vA.contactId, tplApproved, 'missing', { name: 'only-name' });
      const m = await waitMessage(r.messageId, (s) => s === 'FAILED');
      expect(m.errorCode).toBe('TEMPLATE_VARIABLE_MISSING');
      expect(fake.sent().length).toBe(before);
    });

    it('skips a vendor who opted out (SUPPRESSED, no Graph call)', async () => {
      const out = await mkVendor(9, false);
      await prisma.vendorContact.update({
        where: { id: out.contactId },
        data: { waOptInAt: new Date(Date.now() - 1000), waOptOutAt: new Date() },
      });
      const before = fake.sent().length;
      const r = await send(out.phone, out.contactId, tplApproved, 'optout');
      expect(r.status).toBe('SUPPRESSED');
      expect(fake.sent().length).toBe(before);
    });
  });

  // ------------------------------------------------------------------ status webhooks and cost
  describe('delivery status and cost (ATOL-422 / 425)', () => {
    let messageId: string;
    let wamid: string;

    beforeAll(async () => {
      const r = await send(vA.phone, vA.contactId, tplApproved, 'status');
      const m = await waitMessage(r.messageId, (s) => s === 'SENT');
      messageId = m.id;
      wamid = m.providerMsgId as string;
    });

    const status = (s: string, extra: Record<string, unknown> = {}) =>
      waPayload({
        statuses: [
          {
            id: wamid,
            status: s,
            timestamp: String(Math.floor(Date.now() / 1000)),
            recipient_id: vA.phone,
            ...extra,
          },
        ],
      });

    it('updates the message to DELIVERED within seconds and records one cost row from the pricing category', async () => {
      const t0 = Date.now();
      const res = await webhook(
        status('delivered', {
          pricing: { billable: true, pricing_model: 'CBP', category: 'utility' },
        }),
      ).expect(200);
      expect(res.body).toEqual({ received: 1 });
      const m = await waitMessage(messageId, (s) => s === 'DELIVERED', 5000);
      expect(Date.now() - t0).toBeLessThan(5000);
      expect(m).toMatchObject({ billable: true, costCategory: 'utility', costPaise: 12n });
      expect(m.deliveredAt).not.toBeNull();
      const rr = await prisma.requirementRecipient.findFirstOrThrow({
        where: { placementId: p1.id, vendorId: vA.vendorId },
      });
      expect(rr.deliveryStatus).toBe('DELIVERED');
    });

    it('is idempotent: the same webhook delivered twice is processed once', async () => {
      const dup = await webhook(
        status('delivered', {
          pricing: { billable: true, pricing_model: 'CBP', category: 'utility' },
        }),
      ).expect(200);
      expect(dup.body).toEqual({ received: 0 });
    });

    it('never moves a status backwards (read, then a late sent)', async () => {
      await webhook(status('read')).expect(200);
      await waitMessage(messageId, (s) => s === 'READ');
      await webhook(status('sent')).expect(200);
      await waitUntil(
        async () =>
          (await prisma.webhookEvent.findFirst({
            where: { eventId: `st:${wamid}:sent`, status: { in: ['PROCESSED', 'IGNORED'] } },
          })) ?? false,
      );
      expect((await prisma.message.findUniqueOrThrow({ where: { id: messageId } })).status).toBe(
        'READ',
      );
    });

    it('marks a failed send with the Meta error code', async () => {
      const r = await send(vA.phone, vA.contactId, tplApproved, 'fail');
      const m = await waitMessage(r.messageId, (s) => s === 'SENT');
      await webhook(
        waPayload({
          statuses: [
            {
              id: m.providerMsgId,
              status: 'failed',
              timestamp: String(Math.floor(Date.now() / 1000)),
              errors: [{ code: 131026, title: 'Message undeliverable' }],
            },
          ],
        }),
      ).expect(200);
      const failed = await waitMessage(r.messageId, (s) => s === 'FAILED');
      expect(failed.errorCode).toBe('131026');
    });

    it('delivery log and cost summary per branch and month (comms.cost)', async () => {
      const list = await http()
        .get(`${api}/messages`)
        .query({ limit: 50, entityType: 'Placement', entityId: p1.id })
        .set(bearer(admin))
        .expect(200);
      const row = list.body.data.find((m: { id: string }) => m.id === messageId);
      expect(row).toBeDefined();
      // the administrator also holds wa.inbox (doc 03, reconciliation 13): privileged, so the number shows
      expect(row.recipientAddress).not.toContain('x');
      expect(row.template.code).toBe(tplApproved);
      const sum = await http().get(`${api}/messages/cost-summary`).set(bearer(admin)).expect(200);
      expect(sum.body.totals.costPaise).toBeGreaterThanOrEqual(12);
      expect(sum.body.totals.gstPaise).toBe(Math.round((sum.body.totals.costPaise * 18) / 100));
      expect(
        sum.body.byBranch.find((b: { branchId: string }) => b.branchId === p1.branchId).costPaise,
      ).toBeGreaterThanOrEqual(12);
      // D-99: the company budget is compared with the whole company's cost only, never with one branch's
      expect(sum.body.budget.wholeCompany).toBe(true);
      const oneBranch = await http()
        .get(`${api}/messages/cost-summary`)
        .query({ branchId: p1.branchId })
        .set(bearer(admin))
        .expect(200);
      expect(oneBranch.body.budget).toMatchObject({
        wholeCompany: false,
        usedPercent: null,
        levelsCrossed: [],
      });
      const months = await http()
        .get(`${api}/analytics/communication-cost`)
        .query({ branchId: p1.branchId })
        .set(bearer(admin))
        .expect(200);
      expect(months.body.budget).toMatchObject({ wholeCompany: false, overBudget: [] });
      // doc 03: the log and cost dashboard are comms.cost (MD, Director, CMO, CFO, VP, administrator); a BM has none
      await http().get(`${api}/messages/cost-summary`).set(bearer(bm)).expect(403);
      await http().get(`${api}/messages`).set(bearer(bm)).expect(403);
      await http().get(`${api}/messages/${messageId}`).set(bearer(admin)).expect(200);
    });

    it('budget threshold alerts the administrators (80 and 100 percent, once)', async () => {
      await http()
        .patch(`${api}/settings/wa.monthlyBudgetPaise`)
        .set(bearer(admin))
        .send({ value: 1, scope: 'GLOBAL' })
        .expect(200);
      try {
        const res = await app.get(CostService).checkBudget();
        expect(res.alerted).toEqual([80, 100]);
        const adminRow = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
        const n = await prisma.notification.findMany({
          where: { userId: adminRow.id, type: 'wa.budget' },
        });
        expect(n.map((x) => x.titleKey).sort()).toEqual(
          expect.arrayContaining(['notif.wa.budget_100.title', 'notif.wa.budget_80.title']),
        );
        await app.get(RedisService).cache.del('wa:budget:gate');
        expect((await app.get(CostService).checkBudget()).alerted).toEqual([]); // not again this month
      } finally {
        await http().delete(`${api}/settings/wa.monthlyBudgetPaise`).set(bearer(admin));
      }
    });
  });

  // ------------------------------------------------------------------ inbound
  describe('inbound messages (ATOL-422 / 423)', () => {
    it('stores the message, links the vendor by phone, assigns the requirement owner and links the requirement', async () => {
      const id = `wamid.IN_${sfx}_first`;
      await webhook(inboundText(vA.phone, 'Namaste', id)).expect(200);
      const conv = await waitUntil(() => convOf(vA.phone).then((c) => c ?? false));
      expect(conv).toMatchObject({
        vendorId: vA.vendorId,
        vendorContactId: vA.contactId,
        assignedToId: p1.ownerId,
        branchId: p1.branchId,
        status: 'ASSIGNED',
        unreadCount: 1,
        linkedPlacementId: p1.id,
      });
      expect(conv.firstResponseDueAt).not.toBeNull();
      expect(await prisma.waMessage.count({ where: { conversationId: conv.id } })).toBe(1);
      // the same delivery again changes nothing
      await webhook(inboundText(vA.phone, 'Namaste', id)).expect(200);
      await new Promise((r) => setTimeout(r, 600));
      expect(await prisma.waMessage.count({ where: { conversationId: conv.id } })).toBe(1);
      expect((await convOf(vA.phone))?.unreadCount).toBe(1);
    });

    it('creates an unknown-contact conversation for a number that is no vendor', async () => {
      const phone = digits(40);
      phones.push(phone);
      await webhook(inboundText(phone, 'Do you have a truck?')).expect(200);
      const c = await waitUntil(() => convOf(phone).then((x) => x ?? false));
      expect(c).toMatchObject({ vendorId: null, status: 'NEW', assignedToId: null });
    });

    it('opt-out keyword (STOP / रोकें) switches the contact off; the next template is suppressed', async () => {
      await webhook(inboundText(vD.phone, 'रोकें')).expect(200);
      await waitUntil(
        async () =>
          (await prisma.vendorContact.findUniqueOrThrow({ where: { id: vD.contactId } }))
            .waOptOutAt ?? false,
      );
      const r = await send(vD.phone, vD.contactId, tplApproved, 'afterstop');
      await waitMessage(r.messageId, (s) => s === 'SUPPRESSED');
    });

    const autoQuote = async (on: boolean) => {
      if (on)
        await http()
          .patch(`${api}/settings/wa.autoQuoteFromBareReply`)
          .set(bearer(admin))
          .send({ value: true, scope: 'GLOBAL' })
          .expect(200);
      else await http().delete(`${api}/settings/wa.autoQuoteFromBareReply`).set(bearer(admin));
    };

    it('a bare rate is never auto-quoted by default (M17): the setting is off and the reply waits in the inbox', async () => {
      expect(await app.get(SettingsService).get('wa.autoQuoteFromBareReply')).toBe(false);
      const spy = jest.spyOn(quotes, 'submitFromChannel');
      await webhook(inboundText(vA.phone, '14000')).expect(200);
      await waitUntil(async () =>
        (await prisma.waMessage.findFirst({
          where: { conversation: { contactPhone: vA.phone }, body: '14000' },
        }))
          ? true
          : false,
      );
      await new Promise((r) => setTimeout(r, 800));
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('with wa.autoQuoteFromBareReply on, a bare rate on an unambiguous requirement becomes a quote (WHATSAPP_REPLY); ambiguous stays in the inbox', async () => {
      await autoQuote(true);
      const spy = jest.spyOn(quotes, 'submitFromChannel').mockResolvedValue({
        quote: { id: 'q-e2e' },
        created: true,
        revised: false,
        warnings: [],
      } as never);
      await webhook(inboundText(vA.phone, '₹15,000/-')).expect(200);
      await waitUntil(async () => (spy.mock.calls.length ? true : false));
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          vendorId: vA.vendorId,
          placementId: p1.id,
          source: 'WHATSAPP_REPLY',
          ratePaise: 1_500_000,
        }),
      );
      // the handler stores the quote id after submitFromChannel resolves: wait for it, not just for the call
      await waitUntil(async () => {
        const m = await prisma.waMessage.findFirst({
          where: { conversation: { contactPhone: vA.phone }, body: '₹15,000/-' },
        });
        return (m?.aiExtract as { quoteId?: string } | null)?.quoteId === 'q-e2e';
      });
      const wm = await prisma.waMessage.findFirstOrThrow({
        where: { conversation: { contactPhone: vA.phone }, body: '₹15,000/-' },
      });
      expect(wm.aiExtract).toMatchObject({ quoteId: 'q-e2e' });

      spy.mockClear();
      await webhook(inboundText(vB.phone, '15000')).expect(200); // vendor B has two open requirements
      await waitUntil(() => convOf(vB.phone).then((c) => c ?? false));
      await new Promise((r) => setTimeout(r, 800));
      expect(spy).not.toHaveBeenCalled();
      const c = await convOf(vB.phone);
      expect(c?.status).not.toBe('RESOLVED');
      spy.mockRestore();
      await autoQuote(false);
    });

    it('a rejected auto-quote (closed / blacklisted) leaves the reply for staff and records why', async () => {
      await autoQuote(true);
      const spy = jest
        .spyOn(quotes, 'submitFromChannel')
        .mockRejectedValue(new AppException('QUOTE_DEADLINE_PASSED'));
      await webhook(inboundText(vA.phone, '16000')).expect(200);
      const wm = await waitUntil(async () => {
        const m = await prisma.waMessage.findFirst({
          where: { conversation: { contactPhone: vA.phone }, body: '16000' },
        });
        return m?.aiExtract ? m : false;
      });
      expect(wm.aiExtract).toMatchObject({ quoteError: 'QUOTE_DEADLINE_PASSED' });
      spy.mockRestore();
      await autoQuote(false);
    });
  });

  // ------------------------------------------------------------------ shared inbox
  describe('shared inbox (ATOL-424)', () => {
    let convId: string;

    beforeAll(async () => {
      convId = (await convOf(vA.phone))?.id as string;
      // a conversation of another branch must stay invisible to the Mumbai branch manager
      await prisma.waConversation.create({
        data: {
          phoneNumberId: `other-${sfx}`,
          contactPhone: '910000000001',
          branchId: otherBranchId,
          status: 'NEW',
          lastMessageAt: new Date(),
        },
      });
    });

    it('lists the branch conversations only, with the window indicator and unread counts', async () => {
      const list = await http()
        .get(`${api}/wa/conversations`)
        .query({ limit: 100 })
        .set(bearer(bm))
        .expect(200);
      const mine = list.body.data.find((c: { id: string }) => c.id === convId);
      expect(mine).toMatchObject({
        windowOpen: true,
        vendor: { id: vA.vendorId },
        unknownContact: false,
      });
      expect(mine.windowRemainingSec).toBeGreaterThan(23 * 3600);
      expect(
        list.body.data.every(
          (c: { branch: { id: string } | null }) => c.branch?.id === p1.branchId,
        ),
      ).toBe(true);
      const counts = await http()
        .get(`${api}/wa/conversations/unread-count`)
        .set(bearer(bm))
        .expect(200);
      expect(counts.body.conversations).toBeGreaterThanOrEqual(1);
      const other = await prisma.waConversation.findFirstOrThrow({
        where: { phoneNumberId: `other-${sfx}` },
      });
      await http().get(`${api}/wa/conversations/${other.id}`).set(bearer(bm)).expect(404);
      // doc 03: the administrator holds wa.inbox (reconciliation 13); branch scope still applies
      await http().get(`${api}/wa/conversations`).set(bearer(admin)).expect(200);
    });

    it('replies with free text inside the 24 h window (sent on the Graph API, logged with cost 0)', async () => {
      const before = fake.sent().length;
      const res = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-1`)
        .send({ text: 'Rate bhej do bhai' })
        .expect(201);
      expect(res.body.direction).toBe('OUT');
      await waitUntil(async () => fake.sent().length > before);
      await waitUntil(async () =>
        fake
          .sent()
          .some((x) => (x.body as { text?: { body?: string } }).text?.body === 'Rate bhej do bhai'),
      );
      expect(
        fake
          .sent()
          .find((x) => (x.body as { text?: { body?: string } }).text?.body === 'Rate bhej do bhai')
          ?.body,
      ).toMatchObject({ type: 'text', to: vA.phone, text: { body: 'Rate bhej do bhai' } });
      const wa = await prisma.waMessage.findUniqueOrThrow({ where: { id: res.body.id } });
      const m = await waitMessage(wa.messageId as string, (s) => s === 'SENT');
      messageIds.push(m.id);
      expect(m).toMatchObject({ billable: false, costCategory: 'service', costPaise: 0n });
      const conv = await convOf(vA.phone);
      expect(conv).toMatchObject({ status: 'REPLIED', unreadCount: 0 });
      // same Idempotency-Key: same message, no second send
      const again = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-1`)
        .send({ text: 'Rate bhej do bhai' });
      expect(again.body.id).toBe(res.body.id);
      // count this reply only: another e2e process on the shared database can add unrelated sends
      const mine = fake
        .sent()
        .filter(
          (x) =>
            (x.body as { to?: string; text?: { body?: string } }).to === vA.phone &&
            (x.body as { text?: { body?: string } }).text?.body === 'Rate bhej do bhai',
        );
      // on a mismatch the failure shows everything sent since the test began
      expect({
        mine: mine.length,
        sent: fake
          .sent()
          .slice(before)
          .map((x) => x.body),
      }).toMatchObject({
        mine: 1,
      });
    });

    it('outside the window free text is refused (422 WA_WINDOW_CLOSED) and only an approved UTILITY template goes', async () => {
      await prisma.waConversation.update({
        where: { id: convId },
        data: { lastInboundAt: new Date(Date.now() - 30 * 3_600_000) },
      });
      const closed = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-2`)
        .send({ text: 'hello?' })
        .expect(422);
      expect(closed.body.code).toBe('WA_WINDOW_CLOSED');
      expect(closed.body.params.templateRequired).toBe(true);
      const list = await http().get(`${api}/wa/conversations`).set(bearer(bm)).expect(200);
      expect(list.body.data.find((c: { id: string }) => c.id === convId).windowOpen).toBe(false);

      const draft = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-3`)
        .send({ templateCode: tplDraft, vars: { name: 'x' } })
        .expect(422);
      expect(draft.body.code).toBe('TEMPLATE_NOT_APPROVED');
      const missing = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-4`)
        .send({ templateCode: tplApproved, vars: { name: 'x' } })
        .expect(422);
      expect(missing.body.code).toBe('TEMPLATE_VARIABLE_MISSING');

      const before = fake.sent().length;
      const ok = await http()
        .post(`${api}/wa/conversations/${convId}/messages`)
        .set(bearer(bm))
        .set('Idempotency-Key', `reply-${sfx}-5`)
        .send({ templateCode: tplApproved, vars: { name: 'Ramesh', route: 'Pune' } })
        .expect(201);
      expect(ok.body).toMatchObject({ direction: 'OUT', type: 'TEMPLATE' });
      await waitUntil(async () => fake.sent().length > before);
      expect(fake.sent()[before]?.body.template.name).toBe(`atol_${tplApproved}_en`);
      const wa = await prisma.waMessage.findUniqueOrThrow({ where: { id: ok.body.id } });
      messageIds.push(wa.messageId as string);
    });

    it('reads the thread, marks it read, assigns, resolves, reopens and links (audited, scoped)', async () => {
      const msgs = await http()
        .get(`${api}/wa/conversations/${convId}/messages`)
        .query({ limit: 50 })
        .set(bearer(bm))
        .expect(200);
      expect(msgs.body.data.length).toBeGreaterThanOrEqual(3);
      expect(msgs.body.data[0].timestamp >= msgs.body.data[1].timestamp).toBe(true);
      await http().post(`${api}/wa/conversations/${convId}/read`).set(bearer(bm)).expect(204);

      const emp = await prisma.employee.findFirstOrThrow({
        where: { email: 'exec.mumbai@atol.local' },
      });
      const assigned = await http()
        .post(`${api}/wa/conversations/${convId}/assign`)
        .set(bearer(bm))
        .send({ employeeId: emp.id })
        .expect(200);
      expect(assigned.body.assignedTo.id).toBe(emp.id);
      await http()
        .post(`${api}/wa/conversations/${convId}/assign`)
        .set(bearer(bm))
        .send({})
        .expect(422);
      await http()
        .post(`${api}/wa/conversations/${convId}/assign`)
        .set(bearer(bm))
        .send({ branchId: otherBranchId })
        .expect(403); // outside the branch scope

      expect(
        (
          await http()
            .post(`${api}/wa/conversations/${convId}/resolve`)
            .set(bearer(bm))
            .send({ note: 'done' })
            .expect(200)
        ).body.status,
      ).toBe('RESOLVED');
      await http()
        .post(`${api}/wa/conversations/${convId}/resolve`)
        .set(bearer(bm))
        .send({})
        .expect(422);
      expect(
        (await http().post(`${api}/wa/conversations/${convId}/reopen`).set(bearer(bm)).expect(200))
          .body.status,
      ).toBe('ASSIGNED');

      const linked = await http()
        .post(`${api}/wa/conversations/${convId}/link`)
        .set(bearer(bm))
        .send({ placementId: p2.id })
        .expect(200);
      expect(linked.body.linkedPlacement.id).toBe(p2.id);
      const audit = await prisma.auditLog.count({
        where: { entity: 'WaConversation', entityId: convId },
      });
      expect(audit).toBeGreaterThanOrEqual(4);
    });

    it('links an unknown contact to a vendor; a requirement outside the scope is invisible', async () => {
      const phone = digits(41);
      phones.push(phone);
      await webhook(inboundText(phone, 'Hello, I have a truck')).expect(200);
      const c = (await waitUntil(() => convOf(phone).then((x) => x ?? false))) as { id: string };
      // unassigned unknown contacts have no branch yet: only company scope (HQ triage) sees them
      await http()
        .post(`${api}/wa/conversations/${c.id}/link`)
        .set(bearer(bm))
        .send({ vendorId: vB.vendorId })
        .expect(404);
      await prisma.waConversation.update({ where: { id: c.id }, data: { branchId: p1.branchId } }); // HQ triage puts it in a branch
      const linked = await http()
        .post(`${api}/wa/conversations/${c.id}/link`)
        .set(bearer(bm))
        .send({ vendorId: vB.vendorId })
        .expect(200);
      expect(linked.body.vendor.id).toBe(vB.vendorId);
      const base = await prisma.placement
        .findFirstOrThrow({ where: { branchId: otherBranchId } })
        .catch(() => null);
      const own = (await convOf(vA.phone)) as { id: string };
      if (base)
        await http()
          .post(`${api}/wa/conversations/${own.id}/link`)
          .set(bearer(bm))
          .send({ placementId: base.id })
          .expect(404);
    });

    it('quick replies: staff read, template admins write', async () => {
      const list = await http()
        .get(`${api}/quick-replies`)
        .query({ language: 'HI' })
        .set(bearer(bm))
        .expect(200);
      expect(list.body.data.length).toBeGreaterThanOrEqual(12);
      expect(list.body.data[0].language).toBe('HI'); // vendor language first
      const code = `qr_${sfx.slice(-6)}`;
      await http()
        .post(`${api}/quick-replies`)
        .set(bearer(bm))
        .send({ code, language: 'EN', title: 'T', body: 'B' })
        .expect(403);
      const made = await http()
        .post(`${api}/quick-replies`)
        .set(bearer(admin))
        .send({ code, language: 'EN', title: 'Greeting', body: 'Hello' })
        .expect(201);
      await http()
        .post(`${api}/quick-replies`)
        .set(bearer(admin))
        .send({ code, language: 'EN', title: 'Greeting', body: 'Hello' })
        .expect(409);
      await http()
        .patch(`${api}/quick-replies/${made.body.id}`)
        .set(bearer(admin))
        .send({ body: 'Hello there' })
        .expect(200);
      await http().delete(`${api}/quick-replies/${made.body.id}`).set(bearer(admin)).expect(204);
      const after = await http().get(`${api}/quick-replies`).set(bearer(bm)).expect(200);
      expect(after.body.data.find((q: { id: string }) => q.id === made.body.id)).toBeUndefined();
    });
  });

  // ------------------------------------------------------------------ templates, quality
  describe('reply-time templates and connection flag', () => {
    it('wa.reply lists only APPROVED templates (no Meta ids) and previews them; a draft is invisible', async () => {
      const list = await http().get(`${api}/wa/templates/approved`).set(bearer(bm)).expect(200);
      const codes = list.body.data.map((t: { code: string }) => t.code);
      expect(codes).toContain(tplApproved);
      expect(codes).not.toContain(tplDraft);
      const row = list.body.data.find((t: { code: string }) => t.code === tplApproved);
      expect(row).toMatchObject({ sendable: true, language: 'EN', category: 'UTILITY' });
      expect(row.variables).toEqual(['name', 'route']);
      const marketing = await http()
        .get(`${api}/wa/templates/approved`)
        .query({ category: 'MARKETING', language: 'HI' })
        .set(bearer(bm))
        .expect(200);
      expect(marketing.body.data.some((t: { code: string }) => t.code === tplApproved)).toBe(false);
      expect(row).not.toHaveProperty('providerTemplateId');
      expect(row).not.toHaveProperty('createdBy');
      const pv = await http()
        .post(`${api}/wa/templates/${row.id}/preview`)
        .set(bearer(bm))
        .send({ vars: { name: 'Ramesh', route: 'Pune' } })
        .expect(200);
      expect(pv.body).toMatchObject({ body: 'Hello Ramesh, route Pune', sendable: true });
      const draft = await prisma.messageTemplate.findFirstOrThrow({ where: { code: tplDraft } });
      await http()
        .post(`${api}/wa/templates/${draft.id}/preview`)
        .set(bearer(bm))
        .send({ vars: {} })
        .expect(404);
    });

    it('the template list needs wa.reply and the status flag needs wa.inbox; the flag carries booleans only', async () => {
      const u = await createStaffUser(app, ['FIN_EXEC']);
      const s = await login(app, u);
      try {
        await http().get(`${api}/wa/templates/approved`).set(bearer(s)).expect(403);
        await http().get(`${api}/wa/status`).set(bearer(s)).expect(403);
      } finally {
        await deleteUsers(app, [u.id]);
      }
      const st = await http().get(`${api}/wa/status`).set(bearer(bm)).expect(200);
      expect(Object.keys(st.body)).toEqual(['connected']);
      expect(typeof st.body.connected).toBe('boolean');
      await http().get(`${api}/wa/status`).expect(401);
    });
  });

  describe('templates and quality (ATOL-421 / 425)', () => {
    it('submits a draft to Meta, follows the approval webhook and alerts on rejection', async () => {
      const code = `e2e_new_${sfx}`;
      const made = await http()
        .post(`${api}/message-templates`)
        .set(bearer(admin))
        .send({
          code,
          language: 'HI',
          category: 'UTILITY',
          body: 'ATOL {{req_no}} रूट {{route}} के लिए धन्यवाद',
        })
        .expect(201);
      expect(made.body).toMatchObject({
        providerStatus: 'DRAFT',
        variables: ['req_no', 'route'],
        sendable: false,
      });
      const preview = await http()
        .post(`${api}/message-templates/${made.body.id}/preview`)
        .set(bearer(admin))
        .send({ vars: { req_no: 'PL-1' } })
        .expect(200);
      expect(preview.body).toMatchObject({ missing: ['route'], sendable: false });

      const sub = await http()
        .post(`${api}/message-templates/${made.body.id}/submit`)
        .set(bearer(admin))
        .expect(200);
      expect(sub.body.providerStatus).toBe('PENDING');
      const call = fake.calls.find(
        (c) =>
          c.path === `/v20.0/${WA.waba}/message_templates` && c.body.name === `atol_${code}_hi`,
      );
      expect(call?.body).toMatchObject({ language: 'hi', category: 'UTILITY' });
      expect(call?.body.components[0].text).toContain('{{1}}');
      await http()
        .post(`${api}/message-templates/${made.body.id}/submit`)
        .set(bearer(admin))
        .expect(422);
      await http()
        .patch(`${api}/message-templates/${made.body.id}`)
        .set(bearer(admin))
        .send({ body: 'changed body text' })
        .expect(422); // locked while with Meta

      const tplId = sub.body.providerTemplateId as string;
      await webhook(
        waPayload(
          {
            event: 'REJECTED',
            message_template_id: tplId,
            message_template_name: `atol_${code}_hi`,
            message_template_language: 'hi',
            reason: 'INVALID_FORMAT',
          },
          'message_template_status_update',
        ),
      ).expect(200);
      const rej = await waitUntil(async () => {
        const t = await prisma.messageTemplate.findUniqueOrThrow({ where: { id: made.body.id } });
        return t.providerStatus === 'REJECTED' ? t : false;
      });
      expect(rej.rejectionReason).toBe('INVALID_FORMAT');
      const adminRow = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
      expect(
        await prisma.notification.count({
          where: { userId: adminRow.id, type: 'wa.template', entityId: made.body.id },
        }),
      ).toBeGreaterThanOrEqual(1);

      await webhook(
        waPayload(
          {
            event: 'APPROVED',
            message_template_id: tplId,
            message_template_name: `atol_${code}_hi`,
            message_template_language: 'hi',
            message_template_category: 'MARKETING',
          },
          'message_template_status_update',
        ),
      ).expect(200);
      const ok = await waitUntil(async () => {
        const t = await prisma.messageTemplate.findUniqueOrThrow({ where: { id: made.body.id } });
        return t.providerStatus === 'APPROVED' ? t : false;
      });
      expect(ok.providerCategory).toBe('MARKETING'); // Meta recategorised: the UI shows a cost warning
      const view = await http()
        .get(`${api}/message-templates/${made.body.id}`)
        .set(bearer(admin))
        .expect(200);
      expect(view.body).toMatchObject({ categoryMismatch: true, sendable: true });
      await http()
        .get(`${api}/message-templates`)
        .query({ status: 'APPROVED', code })
        .set(bearer(admin))
        .expect(200);
      await http().get(`${api}/message-templates`).set(bearer(bm)).expect(403);
    });

    it('quality webhook flags the number, alerts the admin, and a refresh reads the real rating', async () => {
      await prisma.waPhoneNumber.upsert({
        where: { phoneNumberId: WA.phoneNumberId },
        create: { phoneNumberId: WA.phoneNumberId, qualityRating: 'GREEN' },
        update: { qualityRating: 'GREEN' },
      });
      await prisma.notification.deleteMany({ where: { type: 'wa.quality' } });
      const redis = app.get(RedisService);
      for (const c of [redis.client, redis.cache]) {
        const stale = await c.keys('*notif:dedupe:*wa:quality*');
        if (stale.length) await c.del(...stale);
      }
      await webhook(
        waPayload(
          { display_phone_number: '9199990000', event: 'FLAGGED', current_limit: 'TIER_1K' },
          'phone_number_quality_update',
        ),
      ).expect(200);
      await waitUntil(
        async () =>
          (await prisma.waPhoneNumber.findUnique({ where: { phoneNumberId: WA.phoneNumberId } }))
            ?.qualityRating === 'YELLOW',
      );
      const st = await http().get(`${api}/admin/whatsapp/status`).set(bearer(admin)).expect(200);
      expect(st.body).toMatchObject({
        enabled: true,
        qualityRating: 'YELLOW',
        configured: { credentials: true, webhookSecret: true, flowKey: true },
      });
      expect(JSON.stringify(st.body)).not.toContain('e2e-access-token'); // never a secret
      const adminRow = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
      expect(
        await prisma.notification.count({ where: { userId: adminRow.id, type: 'wa.quality' } }),
      ).toBeGreaterThanOrEqual(1);
      const refreshed = await http()
        .post(`${api}/admin/whatsapp/quality/refresh`)
        .set(bearer(admin))
        .expect(200);
      expect(refreshed.body).toMatchObject({ qualityRating: 'GREEN', messagingTier: 'TIER_1K' });
    });

    it('lists stored webhook events for the admin', async () => {
      const res = await http()
        .get(`${api}/admin/webhook-events`)
        .query({ limit: 5 })
        .set(bearer(admin))
        .expect(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0]).not.toHaveProperty('payload');
      await http()
        .get(`${api}/admin/webhook-events`)
        .set(bearer(await login(app, EXEC)))
        .expect(403);
    });
  });

  // ------------------------------------------------------------------ Flows
  describe('one-tap quote Flow (ATOL-423)', () => {
    const token = `e2e-flow-token-${Date.now().toString(36)}`;
    const flow = async (payload: unknown, opts: { signature?: string } = {}) => {
      const enc = encryptFlowRequest(payload);
      const { raw, signature } = signed(enc.body);
      const res = await http()
        .post(`${api}/webhooks/whatsapp/flows`)
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', opts.signature ?? signature)
        .send(raw);
      return { res, read: () => decryptFlowResponse(res.text, enc.aesKey, enc.iv) };
    };

    beforeAll(async () => {
      await prisma.quoteToken.create({
        data: {
          tokenHash: createHash('sha256').update(token).digest('hex'),
          purpose: 'WA_FLOW',
          placementId: p1.id,
          vendorId: vA.vendorId,
          expiresAt: new Date(Date.now() + 3_600_000),
        },
      });
      await prisma.quoteToken.create({
        data: {
          tokenHash: createHash('sha256').update(`${token}-old`).digest('hex'),
          purpose: 'WA_FLOW',
          placementId: p1.id,
          vendorId: vA.vendorId,
          expiresAt: new Date(Date.now() - 1000),
        },
      });
    });

    it('answers ping, rejects a bad signature (401) and undecryptable data (421)', async () => {
      const ping = await flow({ action: 'ping', version: '3.0' });
      expect(ping.res.status).toBe(200);
      expect(ping.res.headers['content-type']).toContain('text/plain');
      expect(ping.read()).toEqual({ data: { status: 'active' } });
      const bad = await flow({ action: 'ping' }, { signature: 'sha256=' + 'a'.repeat(64) });
      expect(bad.res.status).toBe(401);
      const { raw, signature } = signed({
        encrypted_flow_data: 'AAAA',
        encrypted_aes_key: 'AAAA',
        initial_vector: 'AAAA',
      });
      await http()
        .post(`${api}/webhooks/whatsapp/flows`)
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', signature)
        .send(raw)
        .expect(421);
    });

    it('INIT shows the requirement; validation errors stay on the form; a valid form moves to confirm; confirm submits as WHATSAPP_FLOW', async () => {
      const init = await flow({ action: 'INIT', flow_token: token, version: '3.0' });
      const form = init.read();
      expect(form.screen).toBe('QUOTE_FORM');
      expect(form.data.route).toContain('→');
      expect(form.data.availability_options).toHaveLength(3);

      const bad = (
        await flow({
          action: 'data_exchange',
          screen: 'QUOTE_FORM',
          flow_token: token,
          data: { rate: 'abc', availability: 'NOW' },
        })
      ).read();
      expect(bad.screen).toBe('QUOTE_FORM');
      expect(bad.data.error_message).not.toBe('');
      const low = (
        await flow({
          action: 'data_exchange',
          screen: 'QUOTE_FORM',
          flow_token: token,
          data: { rate: '500', availability: 'NOW' },
        })
      ).read();
      expect(low.data.error_message).not.toBe('');

      const input = {
        rate: '15,000',
        qty_available: '1',
        availability: 'NOW',
        remarks: 'loading extra',
      };
      const confirm = (
        await flow({
          action: 'data_exchange',
          screen: 'QUOTE_FORM',
          flow_token: token,
          data: input,
        })
      ).read();
      expect(confirm.screen).toBe('CONFIRM');
      expect(confirm.data.rate).toBe(15000);

      const spy = jest.spyOn(quotes, 'submitFromChannel').mockResolvedValue({
        quote: { id: 'q-flow' },
        created: true,
        revised: false,
        warnings: [],
      } as never);
      const done = (
        await flow({ action: 'data_exchange', screen: 'CONFIRM', flow_token: token, data: input })
      ).read();
      expect(done.screen).toBe('SUCCESS');
      expect(done.data.extension_message_response.params).toMatchObject({
        flow_token: token,
        quote_id: 'q-flow',
      });
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          vendorId: vA.vendorId,
          placementId: p1.id,
          source: 'WHATSAPP_FLOW',
          ratePaise: 1_500_000,
          qtyAvailable: 1,
          availability: 'NOW',
          remarks: 'loading extra',
        }),
      );
      const key = (spy.mock.calls[0]?.[0] as { clientRequestId?: string }).clientRequestId;
      await flow({ action: 'data_exchange', screen: 'CONFIRM', flow_token: token, data: input });
      expect((spy.mock.calls[1]?.[0] as { clientRequestId?: string }).clientRequestId).toBe(key); // a repeat is the same quote
      spy.mockRestore();
    });

    it('closed requirement, blocked vendor, unknown and expired token all end on a terminal screen', async () => {
      const input = { rate: '15000', qty_available: '1', availability: 'NOW' };
      const closed = jest
        .spyOn(quotes, 'submitFromChannel')
        .mockRejectedValue(new AppException('QUOTE_DEADLINE_PASSED'));
      expect(
        (
          await flow({ action: 'data_exchange', screen: 'CONFIRM', flow_token: token, data: input })
        ).read().screen,
      ).toBe('CLOSED');
      closed.mockRestore();
      const blocked = jest
        .spyOn(quotes, 'submitFromChannel')
        .mockRejectedValue(new AppException('VENDOR_BLACKLISTED'));
      const b = (
        await flow({ action: 'data_exchange', screen: 'CONFIRM', flow_token: token, data: input })
      ).read();
      expect(b.screen).toBe('CLOSED');
      expect(JSON.stringify(b)).not.toMatch(/blacklist/i); // neutral wording
      blocked.mockRestore();
      expect((await flow({ action: 'INIT', flow_token: 'unknown-token-123' })).read().screen).toBe(
        'CLOSED',
      );
      expect((await flow({ action: 'INIT', flow_token: `${token}-old` })).read().screen).toBe(
        'CLOSED',
      );
    });
  });
});
