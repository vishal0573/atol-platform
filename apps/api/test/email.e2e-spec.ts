import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AiService } from '../src/modules/ai/ai.service';
import { FakeAiProvider } from '../src/modules/ai/providers/fake.provider';
import { AiProviderRegistry } from '../src/modules/ai/provider.registry';
import { BriefingService } from '../src/modules/ai/briefing.service';
import { EmailAiJobs } from '../src/modules/ai/email-ai-jobs.service';
import { EmailSlaService } from '../src/modules/email/email-sla.service';
import { EmailSyncService } from '../src/modules/email/email-sync.service';
import { FakeMailProvider } from '../src/modules/email/providers/fake.provider';
import type { RawEmail } from '../src/modules/email/providers/mail-provider';
import { MailProviders } from '../src/modules/email/providers/mail-providers';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

const MKT = { identifier: 'mkt.mumbai@atol.local', password: 'Demo@12345' };

const aiHandler = (req: { system: string }): string => {
  const s = req.system;
  if (s.includes('classify one incoming email'))
    return JSON.stringify({
      category: 'new_enquiry',
      urgency: 'urgent',
      confidence: 0.92,
      needs_reply: true,
      reason: 'asks for a vehicle',
    });
  if (s.includes('"enquiry_type"'))
    return JSON.stringify({
      enquiry_type: 'single_immediate',
      customer_name: 'Demo Buyer',
      lines: [
        {
          origin: 'Mumbai',
          destination: 'Pune',
          vehicle_type_text: '32 ft MXL',
          quantity: 2,
          evidence: 'need 2 trucks',
        },
      ],
      missing_fields: ['loading_date'],
      confidence: 0.8,
    });
  if (s.includes('draft a reply'))
    return JSON.stringify({
      subject: null,
      body: 'Thank you for your email. We will revert shortly.',
      language: 'en',
      assumptions: [],
    });
  if (s.includes('translate between English and Hindi'))
    return JSON.stringify({ translation: '2 ट्रक चाहिए', detected_source_language: 'en' });
  if (s.includes('morning briefing'))
    return JSON.stringify({ language: 'en', headline: 'All calm', sections: [] });
  if (s.includes('summarise the email thread'))
    return JSON.stringify({ summary: 'Customer asks for trucks.' });
  return '{}';
};

describe('Email management and AI assistance (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let exec: Session;
  let bm: Session;
  let admin: Session;
  let mkt: Session;
  let fake: FakeMailProvider;
  let ai: FakeAiProvider;
  let sync: EmailSyncService;
  let sla: EmailSlaService;
  const address = `e2e-${randomBytes(4).toString('hex')}@atol.local`;
  let accountId: string;
  let threadId: string;
  let execEmp: string;
  let mktEmp: string;
  let branchId: string;
  const msgId = (n: string) => `<${n}-${randomUUID()}@client.example>`;
  const firstId = msgId('first');

  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string, key = true) => {
      const r = request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s));
      return key ? r.set('Idempotency-Key', randomUUID()) : r;
    },
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    put: (p: string) => request(app.getHttpServer()).put(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
  });
  let X: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let A: ReturnType<typeof api>;
  let M: ReturnType<typeof api>;

  const raw = (
    over: Partial<RawEmail> & { providerMsgId: string; messageId: string },
  ): RawEmail => ({
    references: [],
    from: { address: 'buyer@demo-client.example', name: 'Demo Buyer' },
    to: [{ address }],
    cc: [],
    subject: 'Need 2 trucks Mumbai to Pune',
    bodyText: 'Hello, need 2 trucks Mumbai to Pune tomorrow. Call 9820012345. Please quote.',
    receivedAt: new Date(),
    folder: 'INBOX',
    headers: {},
    attachments: [],
    ...over,
  });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    admin = await login(app, ADMIN);
    mkt = await login(app, MKT);
    X = api(exec);
    B = api(bm);
    A = api(admin);
    M = api(mkt);
    // settings persist in the e2e database: start from a known state
    await A.put('/ai/settings').send({
      enabled: false,
      provider: 'gemini',
      monthlyBudgetPaise: 500_000,
    });
    fake = new FakeMailProvider();
    app.get(MailProviders).override('ZOHO_API', fake);
    ai = new FakeAiProvider('gemini', aiHandler);
    app.get(AiProviderRegistry).override(ai);
    sync = app.get(EmailSyncService);
    sla = app.get(EmailSlaService);
    execEmp = (
      await prisma.employee.findUniqueOrThrow({ where: { email: 'exec.mumbai@atol.local' } })
    ).id;
    mktEmp = (
      await prisma.employee.findUniqueOrThrow({ where: { email: 'mkt.mumbai@atol.local' } })
    ).id;
    branchId = (await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } })).id;
  });

  afterAll(async () => {
    app.get(MailProviders).override('ZOHO_API', null);
    await app.close();
  });

  describe('mailboxes', () => {
    it('lists mailboxes for inbox users and hides the admin API from them', async () => {
      const r = await X.get('/email/accounts').expect(200);
      expect(r.body.some((a: { address: string }) => a.address === 'sales@atol.local')).toBe(true);
      expect(JSON.stringify(r.body)).not.toMatch(/TokenEnc|passwordEnc/i);
      await X.post('/email/accounts').send({ address }).expect(403);
    });

    it('rejects a mailbox outside the company domains', async () => {
      await A.post('/email/accounts', false).send({ address: 'x@gmail.com' }).expect(422);
    });

    it('connects through the OAuth consent flow and stores encrypted tokens', async () => {
      const start = await A.post('/email/accounts', false)
        .send({ address, branchId, ownerEmployeeId: execEmp })
        .expect(200);
      expect(start.body.authUrl).toContain('state=');
      const cb = await request(app.getHttpServer())
        .get('/api/v1/email/accounts/oauth/callback')
        .query({ code: address, state: start.body.state })
        .expect(302);
      expect(cb.headers['location']).toContain('connect=ok');
      const acc = await prisma.emailAccount.findUniqueOrThrow({ where: { address } });
      accountId = acc.id;
      expect(acc.status).toBe('CONNECTED');
      expect(acc.accessTokenEnc).toBeTruthy();
      expect(acc.accessTokenEnc).not.toContain('fake-access');
      // the state is single-use
      const again = await request(app.getHttpServer())
        .get('/api/v1/email/accounts/oauth/callback')
        .query({ code: address, state: start.body.state })
        .expect(302);
      expect(again.headers['location']).toContain('connect=expired');
    });

    it('updates settings with an audit entry', async () => {
      await A.patch(`/email/accounts/${accountId}`)
        .send({ aiConsent: true, defaultSlaMinutes: 120 })
        .expect(200);
      const log = await prisma.auditLog.findFirst({
        where: { entity: 'EmailAccount', entityId: accountId, action: 'UPDATE' },
      });
      expect(log).toBeTruthy();
    });
  });

  describe('sync, threading and triage', () => {
    it('stores new mail once and threads replies by message id (idempotent)', async () => {
      fake.push(address, raw({ providerMsgId: 'p1', messageId: firstId }));
      fake.push(
        address,
        raw({
          providerMsgId: 'p2',
          messageId: msgId('second'),
          inReplyTo: firstId,
          references: [firstId],
          bodyText: 'Any update?',
        }),
      );
      const a = await sync.syncAccount(accountId);
      expect(a.created).toBe(2);
      const again = await sync.syncAccount(accountId);
      expect(again.created).toBe(0);
      const threads = await prisma.emailThread.findMany({ where: { accountId } });
      expect(threads).toHaveLength(1);
      expect(await prisma.emailMessage.count({ where: { accountId } })).toBe(2);
      threadId = threads[0]!.id;
    });

    it('assigns the owner of the mailbox, arms the timer and opens a reply task', async () => {
      const t = await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } });
      expect(t.assignedToId).toBe(execEmp);
      expect(t.slaDueAt).toBeTruthy();
      const task = await prisma.task.findFirst({
        where: { emailThreadId: threadId, type: 'EMAIL_REPLY' },
        orderBy: { createdAt: 'desc' },
      });
      expect(task?.status).toBe('OPEN');
    });

    it('sends nothing to the provider while AI is disabled, then classifies once enabled', async () => {
      const before = ai.calls.length;
      expect(
        (await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } })).aiCategory,
      ).toBeNull();
      expect(ai.calls.length).toBe(before);
      await A.put('/ai/settings')
        .send({ enabled: true, provider: 'gemini', sources: { email: true, whatsapp: false } })
        .expect(200);
      fake.push(
        address,
        raw({
          providerMsgId: 'p3',
          messageId: msgId('third'),
          subject: 'Another lane',
          from: { address: 'x@other.example', name: 'Other' },
        }),
      );
      await sync.syncAccount(accountId);
      const t3 = await prisma.emailThread.findFirstOrThrow({
        where: { accountId, subject: 'Another lane' },
      });
      expect(t3.aiCategory).toBe('ENQUIRY');
      // masked before the call: the phone number never reaches the model
      const sent = ai.calls.map((c) => c.user).join('\n');
      expect(sent).not.toContain('9820012345');
      const req = await prisma.aiRequest.findFirst({
        where: { feature: 'email.triage' },
        orderBy: { createdAt: 'desc' },
      });
      expect(req?.maskedPromptHash).toHaveLength(64);
    });

    it('marks the mailbox RECONNECT_NEEDED when the provider rejects the token', async () => {
      const { MailProviderError } = await import('../src/modules/email/providers/mail-provider');
      fake.failFetch = new MailProviderError('AUTH', 'invalid_token');
      const r = await sync.syncAccount(accountId);
      fake.failFetch = null;
      expect(r.status).toBe('RECONNECT_NEEDED');
      expect(
        (await prisma.emailAccount.findUniqueOrThrow({ where: { id: accountId } })).status,
      ).toBe('RECONNECT_NEEDED');
      await prisma.emailAccount.update({ where: { id: accountId }, data: { status: 'CONNECTED' } });
    });
  });

  describe('threads', () => {
    it('lists and opens threads inside scope, with search', async () => {
      const list = await X.get(`/email/threads?accountId=${accountId}&assignedTo=me`).expect(200);
      expect(list.body.data.length).toBeGreaterThanOrEqual(2);
      const q = await X.get(`/email/threads?accountId=${accountId}&q=Another`).expect(200);
      expect(q.body.data).toHaveLength(1);
      const t = await X.get(`/email/threads/${threadId}`).expect(200);
      expect(t.body.emailMessages).toHaveLength(2);
      await X.get('/email/threads?q=a').expect(422);
    });

    it('keeps a restricted mailbox invisible to users without a grant', async () => {
      await A.patch(`/email/accounts/${accountId}`).send({ restricted: true }).expect(200);
      const hidden = await X.get(`/email/threads/${threadId}`).expect(404);
      expect(hidden.status).toBe(404);
      await A.patch(`/email/accounts/${accountId}`)
        .send({ grants: [{ employeeId: execEmp, canSend: true }] })
        .expect(200);
      await X.get(`/email/threads/${threadId}`).expect(200);
      await A.patch(`/email/accounts/${accountId}`)
        .send({ restricted: false, grants: [] })
        .expect(200);
    });

    it('reassigns with a new task, notes, pause/resume, category and links', async () => {
      await B.post(`/email/threads/${threadId}/assign`, false)
        .send({ employeeId: mktEmp })
        .expect(200);
      const tasks = await prisma.task.findMany({
        where: { emailThreadId: threadId },
        orderBy: { createdAt: 'asc' },
      });
      expect(tasks.map((t) => t.status)).toEqual(['CANCELLED', 'OPEN']);
      await M.post(`/email/threads/${threadId}/notes`, false)
        .send({ body: 'Called the customer' })
        .expect(201);
      const notes = await M.get(`/email/threads/${threadId}/notes`).expect(200);
      expect(notes.body).toHaveLength(1);
      await M.post(`/email/threads/${threadId}/pause`, false)
        .send({ reason: 'waiting for client' })
        .expect(200);
      expect((await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } })).paused).toBe(
        true,
      );
      await M.post(`/email/threads/${threadId}/resume`, false).expect(200);
      const t = await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } });
      expect(t.paused).toBe(false);
      await M.post(`/email/threads/${threadId}/category`, false)
        .send({ category: 'COMPLAINT' })
        .expect(200);
      expect(
        (await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } })).categoryByUser,
      ).toBe(true);
      const client = await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } });
      await M.post(`/email/threads/${threadId}/link`, false)
        .send({ clientId: client.id })
        .expect(200);
      const audit = await prisma.auditLog.count({
        where: { entity: 'EmailThread', entityId: threadId },
      });
      expect(audit).toBeGreaterThanOrEqual(4);
    });

    it('refuses a hand-over outside the caller team', async () => {
      await M.post(`/email/threads/${threadId}/assign`, false)
        .send({ employeeId: execEmp })
        .expect(403);
    });
  });

  describe('reply timers and escalation', () => {
    it('flags the thread overdue when the timer job fires and ignores stale jobs', async () => {
      const t = await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } });
      const past = new Date(Date.now() - 60_000);
      await prisma.emailThread.update({
        where: { id: threadId },
        data: { slaDueAt: past, overdue: false },
      });
      expect(await sla.onDue(threadId, t.slaDueAt!.getTime())).toBe('STALE');
      expect(await sla.onDue(threadId, past.getTime())).toBe('OVERDUE');
      expect(
        (await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } })).overdue,
      ).toBe(true);
      const note = await prisma.notification.findFirst({
        where: { entityId: threadId, type: 'email.reply_overdue' },
      });
      expect(note).toBeTruthy();
      // the sweeper recovers a lost job
      await prisma.emailThread.update({ where: { id: threadId }, data: { overdue: false } });
      expect(await sla.sweepOverdue()).toBeGreaterThanOrEqual(1);
    });
  });

  describe('replies', () => {
    it('keeps drafts private, blocks unfilled placeholders and sends through the provider once', async () => {
      const d = await M.post(`/email/threads/${threadId}/messages`, false)
        .send({ body: 'Rate is [rate to be added]' })
        .expect(201);
      await M.post(`/email/messages/${d.body.id}/send`).expect(422);
      await M.patch(`/email/messages/${d.body.id}`)
        .send({ body: 'Rate is Rs 18,000 per vehicle.' })
        .expect(200);
      await B.post(`/email/messages/${d.body.id}/send`).expect(404);
      const sent = await M.post(`/email/messages/${d.body.id}/send`).expect(200);
      expect(sent.body.deliveryStatus).toBe('SENT');
      expect(fake.sent).toHaveLength(1);
      expect(fake.sent[0]!.inReplyTo).toBeTruthy();
      const t = await prisma.emailThread.findUniqueOrThrow({ where: { id: threadId } });
      expect(t.status).toBe('REPLIED');
      expect(t.firstRespondedAt).toBeTruthy();
      const task = await prisma.task.findFirst({
        where: { emailThreadId: threadId, status: 'COMPLETED' },
      });
      expect(task).toBeTruthy();
      await M.post(`/email/messages/${d.body.id}/send`).expect(409);
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'EmailMessage', entityId: d.body.id },
      });
      expect(audit).toBeTruthy();
    });

    it('needs email.inbox and email.reply (a finance user has neither)', async () => {
      const u = await createStaffUser(app, ['FIN_EXEC']);
      try {
        const F = api(await login(app, u));
        await F.get('/email/threads').expect(403);
        await F.post(`/email/threads/${threadId}/messages`, false).send({ body: 'Hi' }).expect(403);
        await F.post(`/email/messages/${randomUUID()}/send`).expect(403);
      } finally {
        await deleteUsers(app, [u.id]);
      }
    });

    it('drafts with AI as a suggestion that is never sent by itself', async () => {
      const t3 = await prisma.emailThread.findFirstOrThrow({
        where: { accountId, subject: 'Another lane' },
      });
      const before = fake.sent.length;
      const d = await B.post(`/email/threads/${t3.id}/draft`, false)
        .send({ tone: 'formal' })
        .expect(200);
      expect(d.body.message.isDraft).toBe(true);
      expect(d.body.message.aiRequestId).toBeTruthy();
      expect(fake.sent.length).toBe(before);
      await B.del(`/email/messages/${d.body.message.id}`).expect(200);
      const r = await prisma.aiRequest.findUniqueOrThrow({
        where: { id: d.body.message.aiRequestId },
      });
      expect(r.outcome).toBe('REJECTED');
    });
  });

  describe('enquiry from email', () => {
    it('extracts a draft for review and creates the enquiry linked to the thread', async () => {
      const t3 = await prisma.emailThread.findFirstOrThrow({
        where: { accountId, subject: 'Another lane' },
      });
      await B.post(`/email/threads/${t3.id}/assign`, false)
        .send({ employeeId: mktEmp })
        .expect(200);
      const ex = await M.post(`/email/threads/${t3.id}/extract`, false).expect(200);
      expect(ex.body.prefill.lines[0].originText).toBe('Mumbai');
      expect(await prisma.enquiry.count({ where: { sourceEmailThreadId: t3.id } })).toBe(0);
      const client = await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } });
      const mumbai = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
      const pune = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
      const route = await prisma.route.findFirstOrThrow({
        where: { originId: mumbai.id, destinationId: pune.id },
      });
      const vt = await prisma.vehicleType.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      });
      const created = await M.post(`/email/threads/${t3.id}/create-enquiry`)
        .send({
          type: 'MULTIPLE',
          clientId: client.id,
          lines: [
            {
              routeId: route.id,
              vehicleTypeId: vt.id,
              qty: 2,
              loadingAt: new Date(Date.now() + 48 * 3_600_000).toISOString(),
            },
          ],
        })
        .expect(201);
      const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: created.body.id } });
      expect(e.sourceEmailThreadId).toBe(t3.id);
      expect((await prisma.emailThread.findUniqueOrThrow({ where: { id: t3.id } })).enquiryId).toBe(
        e.id,
      );
      // the timeline names who did it (name only, no contact details)
      const detail = await M.get(`/email/threads/${t3.id}`).expect(200);
      const ev = detail.body.events.find((x: { type: string }) => x.type === 'ENQUIRY_CREATED');
      expect(ev.actor).toEqual({ id: expect.any(String), name: expect.any(String) });
      expect(Object.keys(ev.actor).sort()).toEqual(['id', 'name']);
    });
  });

  describe('AI: translate, budget, provider switch, briefing', () => {
    it('translates and keeps numbers', async () => {
      const r = await X.post('/ai/translate', false)
        .send({ text: 'Need 2 trucks', to: 'hi' })
        .expect(200);
      expect(r.body.original).toBe('Need 2 trucks');
      expect(r.body.translation).toContain('2');
      await X.post('/ai/translate', false).send({ text: 'x', to: 'fr' }).expect(422);
    });

    it('switching the provider changes the next call', async () => {
      const openai = new FakeAiProvider('openai', aiHandler);
      app.get(AiProviderRegistry).override(openai);
      await A.put('/ai/settings').send({ provider: 'openai' }).expect(200);
      await X.post('/ai/translate', false).send({ text: 'Need 2 trucks', to: 'hi' }).expect(200);
      expect(openai.calls).toHaveLength(1);
      await A.put('/ai/settings').send({ provider: 'gemini' }).expect(200);
    });

    it('logs usage and shows it to AI administrators only', async () => {
      const u = await A.get('/ai/usage').expect(200);
      expect(u.body).toBeTruthy();
      await X.get('/ai/usage').expect(403);
      await X.get('/ai/settings').expect(403);
    });

    it('falls back gracefully when the monthly cap is reached', async () => {
      await A.put('/ai/settings').send({ monthlyBudgetPaise: 100 }).expect(200);
      const date = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
      const burn = await prisma.aiUsageDaily.create({
        data: {
          date,
          feature: 'e2e.burn',
          provider: 'gemini',
          calls: 1,
          costPaise: BigInt(1_000_000),
        },
      });
      const r = await X.post('/ai/translate', false).send({ text: 'Need 2 trucks', to: 'hi' });
      expect(r.body.code).toBe('AI_BUDGET_EXHAUSTED');
      // everything else keeps working
      await X.get('/email/threads').expect(200);
      await prisma.aiUsageDaily.delete({ where: { id: burn.id } });
      await A.put('/ai/settings').send({ monthlyBudgetPaise: 500_000 }).expect(200);
    });

    it('returns a plain briefing when AI is disabled, and an AI one when enabled', async () => {
      await A.put('/ai/settings').send({ enabled: false }).expect(200);
      const b = await B.post('/ai/briefing?force=true', false).expect(200);
      expect(b.body.source).toBe('PLAIN');
      expect(b.body.content.headline).toBeTruthy();
      await A.put('/ai/settings').send({ enabled: true }).expect(200);
      const b2 = await B.post('/ai/briefing?force=true', false).expect(200);
      expect(b2.body.source).toBe('AI');
      const today = await B.get('/ai/briefing').expect(200);
      expect(today.body.id).toBe(b2.body.id);
      await X.get('/ai/briefing').expect(403);
    });

    it('never sends subjects of a mailbox without AI consent to the provider in the briefing', async () => {
      // a unique subject on a thread of this mailbox, first in the briefing's order (overdue, oldest SLA)
      const probe = `CONSENT-PROBE-${Date.now().toString(36).replace(/[0-9]/g, 'x')}`;
      const t = await prisma.emailThread.findFirstOrThrow({ where: { accountId } });
      const saved = {
        subject: t.subject,
        overdue: t.overdue,
        slaDueAt: t.slaDueAt,
        status: t.status,
      };
      await prisma.emailThread.update({
        where: { id: t.id },
        data: { subject: probe, overdue: true, slaDueAt: new Date(0), status: 'NEW' },
      });
      const sentFor = async () => {
        const before = ai.calls.length;
        await B.post('/ai/briefing?force=true', false).expect(200);
        return ai.calls
          .slice(before)
          .map((c) => c.user)
          .join(' ');
      };
      try {
        expect(await sentFor()).toContain(probe); // control: with consent the subject is used
        await prisma.emailAccount.update({ where: { id: accountId }, data: { aiConsent: false } });
        expect(await sentFor()).not.toContain(probe);
      } finally {
        await prisma.emailAccount.update({ where: { id: accountId }, data: { aiConsent: true } });
        await prisma.emailThread.update({ where: { id: t.id }, data: saved });
      }
    });
  });

  describe('summary and scorecard', () => {
    it('gives each user a digest and managers the scorecard (scoped)', async () => {
      const d = await B.get('/email/digest').expect(200);
      expect(typeof d.body.overdue).toBe('number');
      const s = await B.get('/email/scorecard').expect(200);
      expect(Array.isArray(s.body.rows)).toBe(true);
      await X.get('/email/scorecard').expect(403);
      const n = await app.get(EmailAiJobs).daily(
        'e2e-' + randomUUID(),
        new Date(),
        async () => '00:00',
        async () => 1,
      );
      expect(n).toBe(true);
    });

    it('stores the nightly scorecard idempotently', async () => {
      const reports = (await import('../src/modules/email/email-report.service'))
        .EmailReportService;
      const svc = app.get(reports);
      const day = new Date().toISOString().slice(0, 10);
      const a = await svc.storeDaily(day);
      const b = await svc.storeDaily(day);
      expect(b).toBe(a);
      const rows = await A.get('/email/scorecard/daily').expect(403);
      expect(rows.status).toBe(403);
    });

    it('serves attachments only through a permission check', async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/email/attachments/${randomUUID()}/download`)
        .expect(401);
      await X.get(`/email/attachments/${randomUUID()}/download`).expect(404);
    });
  });

  it('keeps AiService and BriefingService wired', () => {
    expect(app.get(AiService)).toBeTruthy();
    expect(app.get(BriefingService)).toBeTruthy();
  });
});
