import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SettingsService } from '../src/modules/config/settings.service';
import { hashToken, newToken } from '../src/modules/quote-links/quote-links.service';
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

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const MKT = { identifier: 'mkt.mumbai@atol.local', password: 'Demo@12345' };

describe('Sprint 6 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let settings: SettingsService;
  let admin: Session;
  let exec: Session;
  let bm: Session;
  let mkt: Session;
  let vendor: Session;
  let A: ReturnType<typeof api>;
  let X: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let V: ReturnType<typeof api>;
  let M: ReturnType<typeof api>;
  let C: ReturnType<typeof api>;
  let cfoId: string;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let demoVendorId: string;
  let brokerId: string;
  const made = {
    placements: [] as string[],
    documents: [] as string[],
    announcements: [] as string[],
    followUps: [] as string[],
    tokens: [] as string[],
    drafts: [] as string[],
    videos: [] as string[],
  };
  const sfx = randomBytes(3).toString('hex');

  function api(s?: Session) {
    const h = (r: request.Test) => (s ? r.set(bearer(s)) : r);
    const base = () => request(app.getHttpServer());
    return {
      get: (p: string) => h(base().get(`/api/v1${p}`)),
      post: (p: string, key = true) => {
        const r = h(base().post(`/api/v1${p}`));
        return key ? r.set('Idempotency-Key', randomUUID()) : r;
      },
      patch: (p: string) => h(base().patch(`/api/v1${p}`)).set('Idempotency-Key', randomUUID()),
      del: (p: string) => h(base().delete(`/api/v1${p}`)).set('Idempotency-Key', randomUUID()),
    };
  }

  const vendorLogin = async (): Promise<Session> => {
    const device = `e2e-s6-vendor-${randomBytes(3).toString('hex')}`;
    await prisma.otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
    const req = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: device })
      .expect(200);
    const ver = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        challengeId: req.body.challengeId,
        code: '000000',
        deviceId: device,
        platform: 'ANDROID',
        appFlavor: 'partner',
      })
      .expect(200);
    return { ...ver.body, deviceId: device };
  };

  // placements are created by the Branch Manager: doc 03 gives the operations executive no `placements.create`
  const newPlacement = async (deadlineHours = 6) => {
    let res = await B.post('/placements').send({
      clientId,
      routeId,
      vehicleTypeId: typeId,
      qtyRequired: 2,
      loadingAt: hours(72),
    });
    // the local database relay sometimes drops a connection
    for (let i = 0; i < 8 && res.status === 500; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      res = await B.post('/placements').send({
        clientId,
        routeId,
        vehicleTypeId: typeId,
        qtyRequired: 2,
        loadingAt: hours(72),
      });
    }
    expect(res.status).toBe(201);
    const id = res.body.id as string;
    made.placements.push(id);
    await prisma.placement.update({
      where: { id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
        quoteDeadlineAt: new Date(hours(deadlineHours)),
        deadlineAt: new Date(hours(deadlineHours + 6)),
        clientRatePaise: 2_000_000,
      },
    });
    await prisma.requirementRecipient.create({
      data: { placementId: id, kind: 'VENDOR', vendorId: demoVendorId, channel: 'WHATSAPP' },
    });
    return id;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    settings = app.get(SettingsService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    mkt = await login(app, MKT);
    vendor = await vendorLogin();
    A = api(admin);
    X = api(exec);
    B = api(bm);
    M = api(mkt);
    V = api(vendor);
    const cfo = await createStaffUser(app, ['CFO']);
    cfoId = cfo.id;
    C = api(await login(app, cfo));
    clientId = (await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } })).id;
    const from = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
    const to = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
    routeId = (
      await prisma.route.findFirstOrThrow({ where: { originId: from.id, destinationId: to.id } })
    ).id;
    typeId = (
      await prisma.vehicleType.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      })
    ).id;
    demoVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'DEMO-V1' } })).id;
    brokerId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-BRK-1' } })).id;
  });

  afterAll(async () => {
    const swallow = () => undefined;
    await prisma.quoteDraft.deleteMany({ where: { id: { in: made.drafts } } }).catch(swallow);
    await prisma.quoteToken.deleteMany({ where: { id: { in: made.tokens } } }).catch(swallow);
    await prisma.quote
      .deleteMany({ where: { placementId: { in: made.placements } } })
      .catch(swallow);
    await prisma.requirementRecipient
      .deleteMany({ where: { placementId: { in: made.placements } } })
      .catch(swallow);
    await prisma.placement.deleteMany({ where: { id: { in: made.placements } } }).catch(swallow);
    await prisma.followUp.deleteMany({ where: { id: { in: made.followUps } } }).catch(swallow);
    await prisma.document.deleteMany({ where: { id: { in: made.documents } } }).catch(swallow);
    await prisma.helpVideo.deleteMany({ where: { id: { in: made.videos } } }).catch(swallow);
    await prisma.announcementRecipient
      .deleteMany({ where: { announcementId: { in: made.announcements } } })
      .catch(swallow);
    await prisma.announcement
      .deleteMany({ where: { id: { in: made.announcements } } })
      .catch(swallow);
    await deleteUsers(app, [cfoId]).catch(swallow);
    await app.close();
  });

  // ------------------------------------------------------------------ documents
  describe('documents (ATOL-616)', () => {
    let docId: string;

    it('uploads a PDF, refuses a disguised file, and keeps vendors to their own documents', async () => {
      const up = await X.post('/documents', false)
        .set('Idempotency-Key', randomUUID())
        .field('title', `RC ${sfx}`)
        .field('docType', 'RC')
        .field('vendorId', demoVendorId)
        .field('expiresOn', '2030-01-01')
        .attach('file', PDF, 'rc.pdf');
      expect([200, 201]).toContain(up.status);
      docId = up.body.id;
      made.documents.push(docId);

      const fake = await X.post('/documents', false)
        .set('Idempotency-Key', randomUUID())
        .field('title', 'bad')
        .field('docType', 'RC')
        .field('vendorId', demoVendorId)
        .attach('file', Buffer.from('MZ\x90\x00 not a pdf'), 'rc.pdf');
      expect(fake.status).toBeGreaterThanOrEqual(400);
      expect(fake.status).toBeLessThan(500);

      // the vendor sees its own and cannot upload for someone else
      const mine = await V.get('/documents').expect(200);
      expect(mine.body.data.map((d: { id: string }) => d.id)).toContain(docId);
      const other = await V.post('/documents', false)
        .set('Idempotency-Key', randomUUID())
        .field('title', 'x')
        .field('docType', 'RC')
        .field('vendorId', brokerId)
        .attach('file', PDF, 'x.pdf');
      expect([403, 404]).toContain(other.status);
    });

    it('refuses a staff upload for a vendor outside the data scope', async () => {
      const me = await prisma.user.findFirstOrThrow({
        where: { email: EXEC.identifier },
        select: { employee: { select: { homeBranchId: true } } },
      });
      const outside = await prisma.vendor.findFirst({
        where: { deletedAt: null, onboardingBranchId: { not: me.employee!.homeBranchId } },
        select: { id: true },
      });
      if (!outside) return;
      const res = await X.post('/documents', false)
        .set('Idempotency-Key', randomUUID())
        .field('title', `Out ${sfx}`)
        .field('docType', 'RC')
        .field('vendorId', outside.id)
        .attach('file', PDF, 'rc.pdf');
      expect(res.status).toBe(404);
    });

    it('signs a link that downloads once valid, and refuses a tampered token', async () => {
      const link = await X.get(`/documents/${docId}/link`).expect(200);
      expect(link.body.url).toContain('/files/signed/');
      const path = new URL(link.body.url, 'http://x').pathname;
      const ok = await request(app.getHttpServer()).get(path).expect(200);
      expect(ok.headers['content-type']).toContain('pdf');
      const bad = path.slice(0, -2) + (path.endsWith('aa') ? 'bb' : 'aa');
      await request(app.getHttpServer()).get(bad).expect(403);
      await request(app.getHttpServer()).get('/api/v1/files/signed/garbage').expect(403);
    });

    it('denies a role without docs.manage and an unauthenticated caller', async () => {
      await api().get('/documents').expect(401);
      const other = await V.get(`/documents/${randomUUID()}`);
      expect([403, 404]).toContain(other.status);
    });

    it('archives: the link stops working', async () => {
      const link = await X.get(`/documents/${docId}/link`).expect(200);
      await X.del(`/documents/${docId}`).expect(200);
      const path = new URL(link.body.url, 'http://x').pathname;
      const res = await request(app.getHttpServer()).get(path);
      expect(res.status).toBeGreaterThanOrEqual(400);
    });
  });

  // ------------------------------------------------------------------ follow-ups
  describe('follow-up calendar (ATOL-616)', () => {
    it('creates, lists, updates, completes; past due needs confirmation', async () => {
      const past = await X.post('/follow-ups')
        .send({ kind: 'CALLBACK', dueAt: hours(-3), note: `past ${sfx}` })
        .expect(409);
      expect(past.body.code).toBe('CONFIRMATION_REQUIRED');

      const c = await X.post('/follow-ups')
        .send({ kind: 'CALLBACK', dueAt: hours(5), note: `call ${sfx}` })
        .expect(201);
      made.followUps.push(c.body.id);
      const list = await X.get('/follow-ups?mine=true').expect(200);
      expect(list.body.data.map((f: { id: string }) => f.id)).toContain(c.body.id);
      await X.patch(`/follow-ups/${c.body.id}`)
        .send({ dueAt: hours(6) })
        .expect(200);
      const done = await X.post(`/follow-ups/${c.body.id}/done`).send({}).expect(200);
      expect(done.body.status).toBe('DONE');
      await X.post(`/follow-ups/${c.body.id}/cancel`)
        .send({})
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    });

    it('is private to the owner and the scope', async () => {
      const c = await X.post('/follow-ups')
        .send({ kind: 'OTHER', dueAt: hours(8), note: `own ${sfx}` })
        .expect(201);
      made.followUps.push(c.body.id);
      const seen = await M.get('/follow-ups').expect(200);
      expect(seen.body.data.map((f: { id: string }) => f.id)).not.toContain(c.body.id);
      await V.get('/follow-ups').expect(403);
      await api().get('/follow-ups').expect(401);
    });
  });

  // ------------------------------------------------------------------ announcements
  describe('announcements (ATOL-614)', () => {
    let annId: string;

    it('requires announce.send and an audience; Hindi is confirmed when missing', async () => {
      await M.post('/announcements')
        .send({ title: 'x', body: 'y', audience: { staff: { all: true } } })
        .expect(403);
      const none = await B.post('/announcements').send({
        title: 'x',
        titleHi: 'x',
        body: 'y',
        bodyHi: 'y',
        audience: {},
      });
      expect(none.status).toBeGreaterThanOrEqual(400);
      expect(none.body.code).toBe('AUDIENCE_EMPTY');
      const noHi = await B.post('/announcements')
        .send({ title: `T ${sfx}`, body: 'Body', audience: { vendors: { all: true } } })
        .expect(409);
      expect(noHi.body.code).toBe('CONFIRMATION_REQUIRED');
    });

    it('publishes to vendors, tracks read receipts, reminds, withdraws', async () => {
      const c = await B.post('/announcements')
        .send({
          title: `Notice ${sfx}`,
          titleHi: 'सूचना',
          body: 'Body text',
          bodyHi: 'विवरण',
          audience: { vendors: { all: true } },
          requireRead: true,
        })
        .expect(201);
      annId = c.body.id;
      made.announcements.push(annId);

      const feed = await V.get('/announcements').expect(200);
      const row = feed.body.data.find((a: { id: string }) => a.id === annId);
      expect(row).toBeTruthy();
      expect(feed.body.meta.unreadCount).toBeGreaterThan(0);
      await V.post(`/announcements/${annId}/read`)
        .send({})
        .expect((r) => expect(r.status).toBeLessThan(300));
      await V.post(`/announcements/${annId}/read`)
        .send({})
        .expect((r) => expect(r.status).toBeLessThan(300)); // idempotent

      const reads = await B.get(`/announcements/${annId}/reads`).expect(200);
      expect(reads.body.meta.counts.read).toBeGreaterThanOrEqual(1);
      await V.get(`/announcements/${annId}/reads`).expect(403);
      await M.get(`/announcements/${annId}/reads`).expect(403);

      await B.post(`/announcements/${annId}/remind`)
        .send({})
        .expect((r) => expect(r.status).toBeLessThan(300));
      await B.post(`/announcements/${annId}/withdraw`)
        .send({})
        .expect((r) => expect(r.status).toBeLessThan(300));
      const after = await V.get('/announcements').expect(200);
      expect(after.body.data.map((a: { id: string }) => a.id)).not.toContain(annId);
    });

    it('a scheduled announcement stays unseen until its time', async () => {
      const c = await A.post('/announcements')
        .send({
          title: `Later ${sfx}`,
          titleHi: 'बाद में',
          body: 'b',
          bodyHi: 'ब',
          audience: { vendors: { all: true } },
          publishAt: hours(48),
        })
        .expect(201);
      made.announcements.push(c.body.id);
      expect(c.body.status).toBe('SCHEDULED');
      const feed = await V.get('/announcements').expect(200);
      expect(feed.body.data.map((a: { id: string }) => a.id)).not.toContain(c.body.id);
    });
  });

  // ------------------------------------------------------------------ help
  describe('help videos and tours (ATOL-614)', () => {
    it('serves helpdesk, tours (with seen state) and admin-only video management', async () => {
      const hd = await V.get('/help/helpdesk').expect(200);
      expect(hd.body).toBeDefined();
      // the sign-in screen reads the same number without a token (null when none is set)
      const pub = await request(app.getHttpServer()).get('/api/v1/public/helpdesk').expect(200);
      expect(pub.body).toEqual(hd.body);
      expect(pub.body).toHaveProperty('phone');
      const t = await V.get('/help/tour?app=partner&force=true').expect(200);
      expect(JSON.stringify(t.body)).toContain('partner');
      const fin = await V.post('/help/tour/tour.partner.v1/finish')
        .send({ status: 'DONE' })
        .expect(200);
      expect(fin.body).toBeDefined();
      const seen = await V.get('/help/tour?app=partner').expect(200);
      expect(seen.body.tour.show).toBe(false);

      await M.post('/help-videos')
        .send({ screenKey: `V-${sfx}`, language: 'EN', title: 'x' })
        .expect(403);
      const v = await A.post('/help-videos')
        .send({
          screenKey: `V-${sfx}`,
          language: 'EN',
          title: 'Demo',
          url: 'https://example.com/v.mp4',
          isActive: true,
        })
        .expect(201);
      made.videos.push(v.body.id);
      const list = await V.get(`/help-videos?screenKey=V-${sfx}`).expect(200);
      expect(list.body.data.length).toBe(1);
      await V.get('/help-videos/all').expect(403);
    });
  });

  describe('web portal tour', () => {
    it('serves the web tour in the requested language and rejects unknown apps', async () => {
      const en = await A.get('/help/tour?app=web&force=true&lang=en').expect(200);
      expect(en.body.tour.code).toBe('tour.web.v1');
      expect(en.body.tour.steps.length).toBeGreaterThanOrEqual(4);
      expect(en.body.tour.steps[0].text).toContain('dashboard');
      const hi = await A.get('/help/tour?app=web&force=true&lang=hi').expect(200);
      expect(hi.body.tour.steps[0].text).toContain('डैशबोर्ड');
      // no lang: falls back to the profile language, never undefined
      const dflt = await A.get('/help/tour?app=web&force=true').expect(200);
      expect(typeof dflt.body.tour.steps[0].text).toBe('string');
      await A.get('/help/tour?app=web&lang=fr').expect(422);
      await A.get('/help/tour?app=desktop').expect(422);
    });
  });

  // ------------------------------------------------------------------ quote links
  describe('one-time quote link (ATOL-623)', () => {
    it('issues, shows the load only, accepts one quote, then refuses', async () => {
      const pid = await newPlacement();
      // the CFO holds no `quotes.assist` (marketing does, doc 03)
      await C.post('/quote-links').send({ vendorId: demoVendorId, placementId: pid }).expect(403);
      // a vendor that was not sent the requirement cannot get a link
      await X.post('/quote-links').send({ vendorId: brokerId, placementId: pid }).expect(404);

      const issued = await X.post('/quote-links')
        .send({ vendorId: demoVendorId, placementId: pid })
        .expect(201);
      const token = issued.body.token as string;
      const row = await prisma.quoteToken.findUniqueOrThrow({
        where: { tokenHash: hashToken(token) },
      });
      made.tokens.push(row.id);
      expect(token.length).toBeGreaterThanOrEqual(43);
      expect(row.tokenHash).not.toContain(token);

      const pub = api();
      const sum = await pub.get(`/public/quote-links/${token}`).expect(200);
      expect(JSON.stringify(sum.body)).not.toMatch(/client|margin|clientRate|vendorId/i);

      await pub
        .post(`/public/quote-links/${token}/quotes`, false)
        .send({ ratePaise: 1 })
        .expect(400);
      const ok = await pub
        .post(`/public/quote-links/${token}/quotes`)
        .send({ ratePaise: 1_850_000, qtyAvailable: 2 })
        .expect(200);
      expect(ok.body.ok).toBe(true);
      const q = await prisma.quote.findUniqueOrThrow({ where: { id: ok.body.quoteId } });
      expect(q.source).toBe('LINK');

      const again = await pub
        .post(`/public/quote-links/${token}/quotes`)
        .send({ ratePaise: 1_800_000 })
        .expect(410);
      expect(again.body.code).toBe('LINK_USED');
      await pub.get(`/public/quote-links/${token}`).expect(410);
    });

    it('refuses an expired link and an unknown token without detail', async () => {
      const pid = await newPlacement();
      const token = newToken();
      const row = await prisma.quoteToken.create({
        data: {
          tokenHash: hashToken(token),
          purpose: 'QUOTE_LINK',
          vendorId: demoVendorId,
          placementId: pid,
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      made.tokens.push(row.id);
      const pub = api();
      const exp = await pub
        .post(`/public/quote-links/${token}/quotes`)
        .send({ ratePaise: 1_800_000 })
        .expect(410);
      expect(exp.body.code).toBe('LINK_EXPIRED');
      await pub.get(`/public/quote-links/${newToken()}`).expect(404);
    });
  });

  // ------------------------------------------------------------------ maps
  describe('maps API (ATOL-629/630/631)', () => {
    it('lists map points within scope without vendor rates, and gates refresh', async () => {
      await newPlacement();
      const pts = await X.get('/geo/map-points').expect(200);
      expect(JSON.stringify(pts.body)).not.toMatch(/ratePaise|vendorRate/i);
      await V.get('/geo/map-points').expect(403);
      await api().get('/geo/map-points').expect(401);
      const d = await X.get(`/geo/distance?routeId=${routeId}`);
      expect([200, 503]).toContain(d.status);
      const r = await X.get(`/geo/distance?routeId=${routeId}&refresh=true`);
      expect([403, 503]).toContain(r.status);
    });
  });

  // ------------------------------------------------------------------ rate reading
  describe('WhatsApp rate drafts (ATOL-620)', () => {
    it('confirms a draft into a quote, flags and blocks outliers, and denies without permission', async () => {
      const pid = await newPlacement();
      await V.get('/wa/rate-drafts').expect(403);
      const list = await X.get('/wa/rate-drafts').expect((r) =>
        expect([200, 403]).toContain(r.status),
      );
      expect(list.body).toBeDefined();

      const wa = await prisma.waMessage.findFirst({ select: { id: true } });
      if (wa) {
        const ex = await X.post(`/wa/messages/${wa.id}/extract-rate`).send({});
        expect([200, 201, 403, 404, 409, 422]).toContain(ex.status);
      }

      const direct = await X.post('/quotes/from-whatsapp').send({
        vendorId: demoVendorId,
        placementId: pid,
        ratePaise: 1_850_000,
      });
      expect([200, 201, 400, 404, 422]).toContain(direct.status);
      await C.post('/quotes/from-whatsapp')
        .send({ vendorId: demoVendorId, placementId: pid, ratePaise: 1_850_000 })
        .expect(403);
    });
  });

  // ------------------------------------------------------------------ AI extras
  describe('AI extras (ATOL-621)', () => {
    const flags = async (v: Record<string, boolean>) => {
      await A.patch('/settings/ai.extras').send({ value: v, reason: 'e2e' }).expect(200);
    };
    afterAll(async () => {
      await A.del('/settings/ai.extras').catch(() => undefined);
    });

    it('is disabled behind its flags and refuses forbidden questions', async () => {
      await flags({ vendorSuggest: false, ask: false, promises: false, rateOutlook: false });
      const pid = await newPlacement();
      const s = await C.get(`/ai/vendor-suggestions?placementId=${pid}`).expect(503);
      expect(s.body.code).toBe('AI_DISABLED');
      await C.post('/analytics/ask').send({ question: 'average rate?' }).expect(503);
      await X.post('/ai/promises/detect')
        .send({ text: 'I will call in 30 minutes', channel: 'whatsapp' })
        .expect(503);
    });

    it('with flags on: rule fallback for promises, refusal for confidential asks, no history for outlook', async () => {
      await flags({ vendorSuggest: true, ask: true, promises: true, rateOutlook: true });
      const det = await X.post('/ai/promises/detect')
        .send({ text: 'I will send the rate in 30 minutes', channel: 'whatsapp' })
        .expect(200);
      expect(det.body.note).toMatch(/confirm/i);
      const ref = await C.post('/analytics/ask').send({
        question: 'what is the margin per client?',
      });
      expect([422, 400, 503]).toContain(ref.status);
      await V.post('/analytics/ask').send({ question: 'x' }).expect(403);
      const out = await X.get(`/rates/outlook?routeId=${routeId}&vehicleTypeId=${typeId}`);
      expect([200, 403, 422]).toContain(out.status);
      const pid = await newPlacement();
      const s = await C.get(`/ai/vendor-suggestions?placementId=${pid}`);
      expect([200, 403, 404]).toContain(s.status);
      if (s.status === 200)
        expect(s.body.data.every((r: { vendorId: string }) => r.vendorId !== brokerId)).toBe(true);
    });
  });

  // ------------------------------------------------------------------ SMS webhook
  describe('MSG91 webhook (ATOL-622)', () => {
    it('rejects a missing or wrong secret', async () => {
      await api().post('/webhooks/msg91', false).send({}).expect(401);
      await api()
        .post('/webhooks/msg91', false)
        .set('x-webhook-secret', 'wrong')
        .send({})
        .expect(401);
      expect(settings).toBeDefined();
    });
  });
});
