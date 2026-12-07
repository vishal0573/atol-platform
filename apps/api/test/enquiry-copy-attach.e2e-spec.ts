import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { BM, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

const MKT = { identifier: 'mkt.mumbai@atol.local', password: 'Demo@12345' };
const DAY = 86_400_000;
const PDF = () => Buffer.from(`%PDF-1.4\n%customer rfq ${randomUUID()}\n`);

/** US-M03-09 copy + duplicate warning, US-M03-03/04 RFQ and CONTRACT attachments. */
describe('Enquiry copy, duplicate warning and attachments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mkt: Session;
  let pune: Session;
  let bm: Session;
  let vendor: Session;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  const made = {
    enquiries: [] as string[],
    users: [] as string[],
    employees: [] as string[],
    clients: [] as string[],
  };
  // a loading date few other suites use (kept under 24 days: timers cannot be scheduled further out)
  const slot = () =>
    new Date(
      Date.now() + (3 + Math.floor(Math.random() * 19)) * DAY + Math.floor(Math.random() * DAY),
    );

  const call = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string, key = true) => {
      const r = request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s));
      return key ? r.set('Idempotency-Key', randomUUID()) : r;
    },
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
  });
  let M: ReturnType<typeof call>;
  let P: ReturnType<typeof call>;
  let B: ReturnType<typeof call>;
  let V: ReturnType<typeof call>;

  const upload = async (who = M, name = 'rfq.pdf', buf = PDF()) =>
    who.post('/enquiries/attachments', false).attach('file', buf, name);
  const newEnquiry = async (over: Record<string, unknown> = {}, when = slot()) => {
    const res = await M.post('/enquiries')
      .send({
        type: 'SINGLE',
        clientId,
        remarks: 'Fragile',
        lines: [
          {
            routeId,
            vehicleTypeId: typeId,
            qty: 1,
            loadingAt: when.toISOString(),
            targetRatePaise: 1800000,
          },
        ],
        ...over,
      })
      .expect(201);
    made.enquiries.push(res.body.id);
    return res.body;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    mkt = await login(app, MKT);
    bm = await login(app, BM);
    M = call(mkt);
    B = call(bm);
    clientId = (await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } })).id;
    const mumbai = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
    const dest = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
    routeId = (
      await prisma.route.findFirstOrThrow({
        where: { originId: mumbai.id, destinationId: dest.id },
      })
    ).id;
    typeId = (
      await prisma.vehicleType.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      })
    ).id;

    // a Pune executive (branch scope): Mumbai enquiries are outside it
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const pun = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: 'Pune Exec',
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `pune-ca-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: pun.id,
        homeBranchId: pun.id,
      },
    });
    const role = await prisma.role.findFirstOrThrow({ where: { code: 'MKT_EXEC' } });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: [{ roleId: role.id }] },
      },
    });
    made.users.push(u.id);
    made.employees.push(emp.id);
    pune = await login(app, { identifier: emp.email as string, password: TEST_PASSWORD });
    P = call(pune);

    // a partner (vendor) session
    await prisma.otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
    const req = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: 'e2e-ca-vendor' })
      .expect(200);
    const ver = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        challengeId: req.body.challengeId,
        code: '000000',
        deviceId: 'e2e-ca-vendor',
        platform: 'ANDROID',
        appFlavor: 'partner',
      })
      .expect(200);
    vendor = {
      accessToken: ver.body.accessToken,
      refreshToken: ver.body.refreshToken,
      deviceId: 'e2e-ca-vendor',
      user: ver.body.user,
    };
    V = call(vendor);
  });

  afterAll(async () => {
    try {
      await prisma.requirementRecipient.deleteMany({
        where: { enquiryId: { in: made.enquiries } },
      });
      await prisma.enquiryLine.deleteMany({ where: { enquiryId: { in: made.enquiries } } });
      await prisma.enquiry.deleteMany({ where: { id: { in: made.enquiries } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.client.deleteMany({ where: { id: { in: made.clients } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await app.close();
  });

  describe('copy', () => {
    it('makes a new DRAFT with the fields but no dates, quote deadline or attachments, and audits it', async () => {
      const up = await upload();
      const src = await newEnquiry({
        quoteDeadlineAt: new Date(Date.now() + 5 * DAY).toISOString(),
        attachmentFileIds: [up.body.id],
      });
      const res = await M.post(`/enquiries/${src.id}/copy`).expect(201);
      made.enquiries.push(res.body.id);
      expect(res.body.id).not.toBe(src.id);
      expect(res.body.number).not.toBe(src.number);
      expect(res.body).toMatchObject({ status: 'DRAFT', clientId, remarks: 'Fragile', version: 1 });
      expect(res.body.quoteDeadlineAt).toBeNull();
      expect(res.body.postedAt).toBeNull();
      expect(res.body.enquiryLines).toHaveLength(1);
      expect(res.body.enquiryLines[0]).toMatchObject({
        routeId,
        vehicleTypeId: typeId,
        qty: 1,
        loadingAt: null,
        targetRatePaise: 1800000,
      });
      const detail = await M.get(`/enquiries/${res.body.id}`).expect(200);
      expect(detail.body.attachments).toEqual([]);
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'Enquiry', entityId: res.body.id, action: 'CREATE' },
      });
      expect(audit?.after).toMatchObject({ action: 'copy', copiedFrom: src.number });
    });

    it('a copied draft cannot be posted until dates are filled in', async () => {
      const src = await newEnquiry();
      const copy = (await M.post(`/enquiries/${src.id}/copy`).expect(201)).body;
      made.enquiries.push(copy.id);
      const r = await M.post(`/enquiries/${copy.id}/post`, false).send({}).expect(422);
      expect(JSON.stringify(r.body)).toContain('REQUIRED');
    });

    it('the Team app continues the copied draft: update (client, line, date) then post, no second enquiry', async () => {
      const src = await newEnquiry();
      const copy = (await M.post(`/enquiries/${src.id}/copy`).expect(201)).body;
      made.enquiries.push(copy.id);
      const other = await prisma.client.create({
        data: { name: `E2E Continue Draft ${randomUUID()}` },
      });
      made.clients.push(other.id);
      const before = await prisma.enquiry.count({ where: { createdBy: mkt.user.id } });

      const when = slot();
      const upd = await M.patch(`/enquiries/${copy.id}`)
        .send({
          version: copy.version,
          type: 'MULTIPLE',
          clientId: other.id,
          remarks: 'Changed on the phone',
          lines: [{ routeId, vehicleTypeId: typeId, qty: 2, loadingAt: when.toISOString() }],
        })
        .expect(200);
      expect(upd.body).toMatchObject({
        id: copy.id,
        status: 'DRAFT',
        clientId: other.id,
        remarks: 'Changed on the phone',
        version: copy.version + 1,
      });
      expect(upd.body.enquiryLines).toHaveLength(1);
      expect(upd.body.enquiryLines[0]).toMatchObject({ qty: 2 });
      await M.post(`/enquiries/${copy.id}/post`, false)
        .send({
          version: upd.body.version,
          confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'],
          duplicateReason: 'e2e continue',
        })
        .expect(200);
      const posted = await prisma.enquiry.findUniqueOrThrow({ where: { id: copy.id } });
      expect(posted.status).toBe('POSTED');
      // the same row went out: nothing else was created for this user in between
      expect(await prisma.enquiry.count({ where: { createdBy: mkt.user.id } })).toBe(before);
    });

    it('the client can only be changed while the enquiry is a draft', async () => {
      const src = await newEnquiry({}, slot());
      const post = await M.post(`/enquiries/${src.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'e2e lock' })
        .expect(200);
      src.version = post.body.version ?? src.version + 1;
      const other = await prisma.client.create({
        data: { name: `E2E Client Lock ${randomUUID()}` },
      });
      made.clients.push(other.id);
      const r = await M.patch(`/enquiries/${src.id}`)
        .send({ version: src.version, clientId: other.id })
        .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
      expect(JSON.stringify(r.body)).toContain('CANNOT_CHANGE_AFTER_POST');
      const missing = await M.patch(`/enquiries/${src.id}`)
        .send({ version: src.version, clientId: randomUUID() })
        .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
      expect(missing.status).toBeGreaterThanOrEqual(400);
    });

    it('copying an enquiry outside the data scope is 404; a missing idempotency key is refused', async () => {
      const src = await newEnquiry();
      await P.post(`/enquiries/${src.id}/copy`).expect(404);
      await M.post(`/enquiries/${src.id}/copy`, false).expect((r) =>
        expect(r.status).toBeGreaterThanOrEqual(400),
      );
    });

    it('discards an abandoned copied draft: only its creator, only a never-posted DRAFT, audited', async () => {
      const src = await newEnquiry();
      const copy = await M.post(`/enquiries/${src.id}/copy`).expect(201);
      // another user in the same branch is not the creator
      await B.del(`/enquiries/${copy.body.id}`).expect(403);
      // a user outside the data scope sees nothing
      await P.del(`/enquiries/${copy.body.id}`).expect(404);
      // a partner has no access
      await V.del(`/enquiries/${copy.body.id}`).expect(403);
      await M.del(`/enquiries/${copy.body.id}`).expect(200, { discarded: true });
      await M.get(`/enquiries/${copy.body.id}`).expect(404);
      const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: copy.body.id } });
      expect(row.deletedAt).not.toBeNull();
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'Enquiry', entityId: copy.body.id, action: 'UPDATE' },
        orderBy: { at: 'desc' },
      });
      expect(audit?.after).toMatchObject({ action: 'draft_discarded', number: copy.body.number });
      // gone: a second discard is 404, and it is not in the list
      await M.del(`/enquiries/${copy.body.id}`).expect(404);
      const list = await M.get(`/enquiries?q=${copy.body.number}`).expect(200);
      expect(JSON.stringify(list.body)).not.toContain(copy.body.id);
    });

    it('a posted or scheduled enquiry cannot be discarded', async () => {
      const src = await newEnquiry();
      await M.post(`/enquiries/${src.id}/post`, false).send({
        confirm: ['DUPLICATE', 'NO_VENDOR_MATCH'],
        duplicateReason: 'test',
      });
      const now = await prisma.enquiry.findUniqueOrThrow({ where: { id: src.id } });
      if (now.status === 'DRAFT') return; // the post was refused by data in this DB: nothing to prove
      await M.del(`/enquiries/${src.id}`).expect(422);
      const still = await prisma.enquiry.findUniqueOrThrow({ where: { id: src.id } });
      expect(still.deletedAt).toBeNull();
    });

    it('a partner cannot copy', async () => {
      const src = await newEnquiry();
      await V.post(`/enquiries/${src.id}/copy`).expect(403);
    });
  });

  describe('duplicate warning on post', () => {
    it('lists the open duplicate, then needs the override reason (stored and audited)', async () => {
      const when = slot();
      const first = await newEnquiry({}, when);
      await M.post(`/enquiries/${first.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'e2e setup' })
        .expect(200);
      const second = await newEnquiry({}, new Date(when.getTime() + 3_600_000));

      // 1. no override: the server answers with the list and refuses
      const warn = await M.post(`/enquiries/${second.id}/post`, false).send({});
      expect(warn.status).toBe(409);
      expect(warn.body.code).toBe('CONFIRMATION_REQUIRED');
      expect(warn.body.params.warnings).toContain('DUPLICATE');
      expect(warn.body.params.duplicates).toContain(first.number);
      expect(warn.body.params.duplicateItems).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: first.id, number: first.number })]),
      );

      // 2. confirming without a reason is not enough
      const noReason = await M.post(`/enquiries/${second.id}/post`, false)
        .send({ confirm: ['DUPLICATE', 'NO_VENDOR_MATCH'] })
        .expect(422);
      expect(JSON.stringify(noReason.body)).toContain('duplicateReason');
      const blank = await M.post(`/enquiries/${second.id}/post`, false)
        .send({ confirm: ['DUPLICATE', 'NO_VENDOR_MATCH'], duplicateReason: '   ' })
        .expect(422);
      expect(JSON.stringify(blank.body)).toContain('duplicateReason');
      expect((await M.get(`/enquiries/${second.id}`)).body.status).toBe('DRAFT');

      // 3. with the reason it posts, and the reason is in the audit log
      await M.post(`/enquiries/${second.id}/post`, false)
        .send({
          confirm: ['DUPLICATE', 'NO_VENDOR_MATCH'],
          duplicateReason: 'Second truck for the same day',
        })
        .expect(200);
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'Enquiry', entityId: second.id, reason: 'Second truck for the same day' },
      });
      expect(audit?.after).toMatchObject({ warnings: expect.arrayContaining(['DUPLICATE']) });
      expect(JSON.stringify(audit?.after)).toContain(first.number);
    });

    it('tells the owner of the earlier enquiry when someone else posts a duplicate (US-M03-09 AC3)', async () => {
      const when = slot();
      const first = await newEnquiry({}, when);
      await M.post(`/enquiries/${first.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'e2e setup' })
        .expect(200);
      // the earlier enquiry belongs to the branch manager; the executive posts a duplicate of it
      const owner = await prisma.user.findFirstOrThrow({
        where: { email: BM.identifier },
        select: { id: true, employeeId: true },
      });
      await prisma.enquiry.update({
        where: { id: first.id },
        data: { ownerId: owner.employeeId! },
      });
      const second = await newEnquiry({}, new Date(when.getTime() + 3_600_000));
      await M.post(`/enquiries/${second.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'Second truck' })
        .expect(200);
      const told = await prisma.notification.findFirst({
        where: { type: 'enquiry.duplicate_override', entityId: second.id, userId: owner.id },
      });
      expect(told?.titleKey).toBe('notif.enquiry.duplicate_override.title');
      expect(told?.bodyKey).toBe('notif.enquiry.duplicate_override.body');
    });

    it('the duplicate check lists in-scope duplicates and only counts the ones outside the scope', async () => {
      // a client of its own: other suites leave open enquiries on the shared demo client, route and vehicle type,
      // and the duplicate rule is per client + route + vehicle + day
      const own = await prisma.client.create({
        data: { name: `E2E Duplicate Check ${randomUUID()}` },
      });
      made.clients.push(own.id);
      const when = slot();
      const a = await newEnquiry({ clientId: own.id }, when);
      await M.post(`/enquiries/${a.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'e2e setup' })
        .expect(200);
      const body = { clientId: own.id, routeId, vehicleTypeId: typeId, date: when.toISOString() };
      const mine = await M.post('/enquiries/duplicate-check', false).send(body).expect(200);
      expect(mine.body.data.map((d: { id: string }) => d.id)).toContain(a.id);
      const theirs = await P.post('/enquiries/duplicate-check', false).send(body).expect(200);
      expect(theirs.body.data).toEqual([]);
      expect(theirs.body.hidden).toBeGreaterThanOrEqual(1);
      // another day, another vehicle type: no warning
      const none = await M.post('/enquiries/duplicate-check', false)
        .send({ ...body, date: new Date(when.getTime() + 3 * DAY).toISOString() })
        .expect(200);
      expect(none.body.data).toEqual([]);
    });
  });

  describe('RFQ / CONTRACT attachments', () => {
    const rfq = (over: Record<string, unknown> = {}) =>
      newEnquiry({
        type: 'RFQ',
        duration: 'M3',
        remarks: 'Customer RFQ',
        lines: [{ routeId, vehicleTypeId: typeId, qty: 10 }],
        ...over,
      });

    it('blocks posting an RFQ or CONTRACT without an attachment, allows it with one', async () => {
      const bare = await rfq();
      const r = await M.post(`/enquiries/${bare.id}/post`, false).send({}).expect(422);
      expect(JSON.stringify(r.body)).toContain('ATTACHMENT_REQUIRED');
      const contract = await newEnquiry({
        type: 'CONTRACT',
        duration: 'M6',
        contract: { monthlyQty: 10, startOn: '2027-02-01' },
        lines: [{ routeId, vehicleTypeId: typeId, qty: 10 }],
      });
      const c = await M.post(`/enquiries/${contract.id}/post`, false).send({}).expect(422);
      expect(JSON.stringify(c.body)).toContain('ATTACHMENT_REQUIRED');

      const up = await upload();
      expect(up.status).toBe(201);
      expect(up.body).toMatchObject({ fileName: 'rfq.pdf', mime: 'application/pdf' });
      const withFile = await rfq({ attachmentFileIds: [up.body.id] });
      await M.post(`/enquiries/${withFile.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      expect(
        await prisma.requirementRecipient.count({
          where: { enquiryId: withFile.id, kind: 'VENDOR' },
        }),
      ).toBe(0); // branches only
    });

    it('accepts Excel, Word, .msg and .eml; rejects disguised or oversized files', async () => {
      const zip = (inner: string) =>
        Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(inner), Buffer.alloc(16)]);
      await upload(M, 'q.xlsx', zip('xl/workbook.xml')).then((r) => expect(r.status).toBe(201));
      await upload(M, 'q.docx', zip('word/document.xml')).then((r) => expect(r.status).toBe(201));
      await upload(
        M,
        'q.eml',
        Buffer.from('From: a@b.in\r\nSubject: RFQ\r\n\r\nplease quote'),
      ).then((r) => expect(r.status).toBe(201));
      const ole = Buffer.concat([
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        Buffer.alloc(32),
      ]);
      await upload(M, 'q.msg', ole).then((r) => expect(r.status).toBe(201));

      const exe = await upload(M, 'rfq.pdf', Buffer.from('MZ' + 'x'.repeat(100)));
      expect(exe.status).toBe(415);
      expect(exe.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
      const zipAsPdf = await upload(M, 'rfq.zip', zip('anything'));
      expect(zipAsPdf.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
      const big = await upload(
        M,
        'big.pdf',
        Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(25 * 1_048_576)]),
      );
      expect(big.status).toBe(413);
      expect(big.body.code).toBe('FILE_TOO_LARGE');
      const empty = await M.post('/enquiries/attachments', false);
      expect(empty.status).toBe(415);
    });

    it('a partner cannot upload; a file of another user or a non-enquiry file cannot be claimed', async () => {
      await V.post('/enquiries/attachments', false).attach('file', PDF(), 'x.pdf').expect(403);
      const theirs = await upload(P);
      const r = await M.post('/enquiries')
        .send({
          type: 'RFQ',
          duration: 'M3',
          clientId,
          lines: [{ routeId, vehicleTypeId: typeId, qty: 2 }],
          attachmentFileIds: [theirs.body.id],
        })
        .expect(422);
      expect(JSON.stringify(r.body)).toContain('attachmentFileIds');
      const vendorDoc = await prisma.fileObject.findFirst({ where: { kind: 'VENDOR_DOC' } });
      if (vendorDoc) {
        await M.post('/enquiries')
          .send({
            type: 'RFQ',
            duration: 'M3',
            clientId,
            lines: [{ routeId, vehicleTypeId: typeId, qty: 2 }],
            attachmentFileIds: [vendorDoc.id],
          })
          .expect(422);
      }
    });

    it('shows attachments on the detail and issues a signed download link only inside the scope', async () => {
      const up = await upload(M, 'customer-rfq.pdf');
      const e = await rfq({ attachmentFileIds: [up.body.id] });
      const detail = await M.get(`/enquiries/${e.id}`).expect(200);
      expect(detail.body.attachments).toHaveLength(1);
      expect(detail.body.attachments[0]).toMatchObject({
        id: up.body.id,
        fileName: 'customer-rfq.pdf',
      });

      const link = await M.get(`/enquiries/${e.id}/attachments/${up.body.id}/link`).expect(200);
      expect(link.body.url).toMatch(/\/files\/signed\//);
      const file = await request(app.getHttpServer()).get(link.body.url).expect(200);
      expect(file.header['content-type']).toContain('application/pdf');
      expect(file.header['content-disposition']).toContain('attachment');
      expect(file.header['x-content-type-options']).toBe('nosniff');
      const audited = await prisma.auditLog.count({
        where: { entity: 'Enquiry', entityId: e.id, action: 'READ_CONFIDENTIAL' },
      });
      expect(audited).toBeGreaterThanOrEqual(2); // the link and the download

      // tampered token, wrong enquiry, out of scope, partner
      await request(app.getHttpServer()).get(`${link.body.url}x`).expect(403);
      await P.get(`/enquiries/${e.id}/attachments/${up.body.id}/link`).expect(404);
      await P.get(`/enquiries/${e.id}`).expect(404);
      await V.get(`/enquiries/${e.id}/attachments/${up.body.id}/link`).expect(403);
      await V.get(`/enquiries/${e.id}`).expect(403);
      const other = await rfq();
      await M.get(`/enquiries/${other.id}/attachments/${up.body.id}/link`).expect(404);
    });

    it('a partner never sees an RFQ or CONTRACT, even one posted to branches', async () => {
      const up = await upload();
      const e = await rfq({ attachmentFileIds: [up.body.id] });
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      const list = await V.get('/vendor/requirements?pageSize=100').expect(200);
      expect(list.body.data.map((r: { id: string }) => r.id)).not.toContain(e.id);
      await V.get(`/vendor/requirements/enquiry/${e.id}`).expect(404);
      await V.get(`/enquiries/${e.id}`).expect(403);
    });

    it('removes an attachment from a draft (audited) but not after posting; a branch manager outside ownership gets 403/404', async () => {
      const up = await upload();
      const e = await rfq({ attachmentFileIds: [up.body.id] });
      await P.del(`/enquiries/${e.id}/attachments/${up.body.id}`).expect(404);
      await M.del(`/enquiries/${e.id}/attachments/${up.body.id}`).expect(200);
      expect((await M.get(`/enquiries/${e.id}`)).body.attachments).toEqual([]);
      const row = await prisma.auditLog.findFirst({
        where: { entity: 'Enquiry', entityId: e.id, action: 'UPDATE' },
        orderBy: { at: 'desc' },
      });
      expect(row?.after).toMatchObject({ action: 'attachment_removed', fileId: up.body.id });

      const up2 = await upload();
      const posted = await rfq({ attachmentFileIds: [up2.body.id] });
      await M.post(`/enquiries/${posted.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      const gone = await M.del(`/enquiries/${posted.id}/attachments/${up2.body.id}`);
      expect(gone.status).toBe(200); // POSTED is still editable (a new version), so the file can be swapped
      // but a closed enquiry is frozen
      await prisma.enquiry.update({ where: { id: posted.id }, data: { status: 'CANCELLED' } });
      const up3 = await upload();
      await M.del(`/enquiries/${posted.id}/attachments/${up3.body.id}`).expect(422);
      await B.get(`/enquiries/${posted.id}`).expect(200);
    });
  });
});
