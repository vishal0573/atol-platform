import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ExcelJS } from '../src/modules/imports/excel-io';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp } from './helpers';
import { PermStaff } from './perm-staff';

/** US-M17-10 (WhatsApp response report) and US-M13-13 criteria 3 and 4 (app adoption): figures, scope, drill-down, export. */
describe('WhatsApp response report and app adoption (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  const sfx = randomBytes(3).toString('hex');
  const convIds: string[] = [];
  const vendorIds: string[] = [];
  const userIds: string[] = [];
  let mum: { id: string; regionId: string };
  let other: { id: string; regionId: string };

  const binary = (
    res: NodeJS.ReadableStream,
    cb: (err: Error | null, body: Buffer) => void,
  ): void => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  };

  // 2026-03-10 (IST day); minutes after 05:00 UTC
  const at = (min: number) => new Date(Date.UTC(2026, 2, 10, 5, 0) + min * 60_000);
  const DAY = 'from=2026-03-10&to=2026-03-10';

  async function conv(o: {
    branchId: string | null;
    assignedToId: string | null;
    inMin: number;
    replyMin?: number;
    dueMin: number | null;
    status: 'NEW' | 'ASSIGNED' | 'REPLIED' | 'RESOLVED';
    earlier?: boolean;
    type?: 'TEXT' | 'REACTION';
  }) {
    const phone = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
    const msgs: { direction: 'IN' | 'OUT'; timestamp: Date; type: 'TEXT' | 'REACTION' }[] = [];
    if (o.earlier) {
      msgs.push({ direction: 'IN', timestamp: new Date('2026-03-01T05:00:00Z'), type: 'TEXT' });
      msgs.push({ direction: 'OUT', timestamp: new Date('2026-03-01T05:05:00Z'), type: 'TEXT' });
    }
    msgs.push({ direction: 'IN', timestamp: at(o.inMin), type: o.type ?? 'TEXT' });
    if (o.replyMin !== undefined)
      msgs.push({ direction: 'OUT', timestamp: at(o.replyMin), type: 'TEXT' });
    const c = await prisma.waConversation.create({
      data: {
        phoneNumberId: `e2e-rep-${sfx}`,
        contactPhone: phone,
        branchId: o.branchId,
        assignedToId: o.assignedToId,
        status: o.status,
        lastInboundAt: at(o.inMin),
        createdAt: o.earlier ? new Date('2026-03-01T05:00:00Z') : at(o.inMin),
        firstResponseDueAt: o.dueMin === null ? null : at(o.dueMin),
        firstRespondedAt: o.replyMin === undefined ? null : at(o.replyMin),
        waMessages: { create: msgs.map((m) => ({ ...m, status: 'DELIVERED' })) },
      },
    });
    convIds.push(c.id);
    return c.id;
  }

  /** Staff whose role and own area are both the whole company (the helper builds branch-area staff). */
  async function companyUser(name: string, codes: string[]) {
    const u = await staff.make({ name, roles: [await staff.role(codes, 'COMPANY')] });
    await prisma.employee.update({
      where: { id: u.employeeId },
      data: { scopeType: 'COMPANY', scopeId: null },
    });
    return u;
  }

  let rm: Awaited<ReturnType<PermStaff['make']>>;
  let bm: Awaited<ReturnType<PermStaff['make']>>;
  let c1: string;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
    mum = await prisma.branch.findFirstOrThrow({
      where: { code: 'MUM' },
      select: { id: true, regionId: true },
    });
    other = await prisma.branch.findFirstOrThrow({
      where: { regionId: { not: mum.regionId } },
      select: { id: true, regionId: true },
    });
    await staff.make({
      name: 'Rep Director',
      roles: ['DIRECTOR'],
      scopeType: 'ZONE',
      levelRank: 3,
    });
    rm = await staff.make({
      name: 'Rep RM',
      roles: ['RM'],
      scopeType: 'REGION',
      levelRank: 7,
    });
    bm = await staff.make({ name: 'Rep BM', roles: ['BRANCH_MANAGER'], levelRank: 8 });
    // company-wide view for the figures: the director's data scope is the role's, so use the admin-like custom role
    const a = rm.employeeId;
    const b = bm.employeeId;
    c1 = await conv({
      branchId: mum.id,
      assignedToId: a,
      inMin: 0,
      replyMin: 10,
      dueMin: 15,
      status: 'REPLIED',
    });
    await conv({
      branchId: mum.id,
      assignedToId: a,
      inMin: 60,
      replyMin: 100,
      dueMin: 75,
      status: 'REPLIED',
    });
    await conv({ branchId: mum.id, assignedToId: a, inMin: 120, dueMin: 135, status: 'ASSIGNED' });
    await conv({
      branchId: mum.id,
      assignedToId: b,
      inMin: 0,
      replyMin: 20,
      dueMin: 15,
      status: 'REPLIED',
    });
    await conv({ branchId: other.id, assignedToId: null, inMin: 0, dueMin: 15, status: 'NEW' });
    // reaction only: no reply clock, not in the report
    await conv({
      branchId: mum.id,
      assignedToId: a,
      inMin: 0,
      dueMin: null,
      status: 'NEW',
      type: 'REACTION',
    });
    // second round of an old conversation: the clock of this round starts at 05:00, not on 1 March
    await conv({
      branchId: mum.id,
      assignedToId: a,
      inMin: 0,
      replyMin: 30,
      dueMin: 15,
      status: 'REPLIED',
      earlier: true,
    });
  });

  afterAll(async () => {
    await prisma.waConversation.deleteMany({ where: { id: { in: convIds } } });
    await prisma.device.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.vendorContact.deleteMany({ where: { vendorId: { in: vendorIds } } });
    await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
    await staff.cleanup();
    await app.close();
  });

  describe('US-M17-10 response report', () => {
    it('computes the figures for a branch user (own branch only) with SQL median', async () => {
      const r = await bm.call.get(`/reports/wa-response?${DAY}`).expect(200);
      // the branch manager sees MUM only: 5 conversations, replies 10 / 40 / 20 / 30 min
      expect(r.body.totals).toMatchObject({
        conversations: 5,
        replied: 4,
        withinTimer: 1,
        unanswered: 1,
        medianFirstReplyMin: 25,
        pctWithinTimer: 20, // 1 of 4 replied + 1 overdue unanswered
      });
      expect(r.body.byBranch).toHaveLength(1);
      expect(r.body.byBranch[0].branchId).toBe(mum.id);
      const person = (id: string) =>
        r.body.byPerson.find((p: { personId: string }) => p.personId === id);
      expect(person(rm.employeeId)).toMatchObject({
        conversations: 4,
        replied: 3,
        unanswered: 1,
        medianFirstReplyMin: 30,
        pctWithinTimer: 25,
      });
      expect(person(bm.employeeId)).toMatchObject({
        conversations: 1,
        medianFirstReplyMin: 20,
        pctWithinTimer: 0,
      });
    });

    it('an RM sees only the branches of their region', async () => {
      const r = await rm.call.get(`/reports/wa-response?${DAY}`).expect(200);
      expect(r.body.byBranch.map((b: { branchId: string }) => b.branchId)).not.toContain(other.id);
      expect(r.body.totals.conversations).toBeGreaterThanOrEqual(5);
      const all = await rm.call
        .get(`/reports/wa-response/conversations?${DAY}&metric=all&pageSize=100`)
        .expect(200);
      for (const row of all.body.data) expect(row.branch?.id === other.id).toBe(false);
      // asking for a branch outside the scope returns nothing, not the other region's data
      const out = await rm.call.get(`/reports/wa-response?${DAY}&branchId=${other.id}`).expect(200);
      expect(out.body.totals.conversations).toBe(0);
    });

    it('a user with company data scope sees both regions and an unassigned branch row', async () => {
      const co = await companyUser('Rep Company', ['wa.report', 'reports.export']);
      const r = await co.call.get(`/reports/wa-response?${DAY}`).expect(200);
      expect(r.body.totals).toMatchObject({
        conversations: 6,
        replied: 4,
        withinTimer: 1,
        unanswered: 2,
        medianFirstReplyMin: 25,
        pctWithinTimer: 16.7,
      });
      const ids = r.body.byBranch.map((b: { branchId: string }) => b.branchId);
      expect(ids).toEqual(expect.arrayContaining([mum.id, other.id]));
      expect(r.body.byPerson.some((p: { personId: string | null }) => p.personId === null)).toBe(
        true,
      );
    });

    it('drills down from a number to its conversations, with the same scope', async () => {
      const un = await bm.call
        .get(`/reports/wa-response/conversations?${DAY}&metric=unanswered&person=${rm.employeeId}`)
        .expect(200);
      expect(un.body.meta.total).toBe(1);
      expect(un.body.data[0]).toMatchObject({ outcome: 'UNANSWERED', status: 'ASSIGNED' });
      const late = await bm.call
        .get(`/reports/wa-response/conversations?${DAY}&metric=late&branch=${mum.id}`)
        .expect(200);
      expect(late.body.meta.total).toBe(3);
      const within = await bm.call
        .get(`/reports/wa-response/conversations?${DAY}&metric=within`)
        .expect(200);
      expect(within.body.data.map((d: { id: string }) => d.id)).toEqual([c1]);
      expect(within.body.data[0].replyMin).toBe(10);
      // the number is masked, never the full one
      expect(within.body.data[0].contactPhoneMasked).toMatch(/x/);
      await bm.call.get(`/reports/wa-response/conversations?${DAY}&metric=bogus`).expect(422);
    });

    it('validates the period and needs wa.report', async () => {
      await bm.call.get('/reports/wa-response?from=2026-03-10&to=2026-03-01').expect(422);
      await bm.call.get('/reports/wa-response?from=2020-01-01&to=2026-03-01').expect(422);
      const ops = await staff.make({
        name: 'Rep Ops',
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      await ops.call.get(`/reports/wa-response?${DAY}`).expect(403);
      await ops.call.get(`/reports/wa-response/conversations?${DAY}`).expect(403);
      await ops.call.get(`/reports/wa-response/export?${DAY}`).expect(403);
    });

    it('exports an Excel file with the screen figures, needs reports.export, and is audited', async () => {
      const res = await bm.call
        .get(`/reports/wa-response/export?${DAY}`)
        .buffer(true)
        .parse(binary as never)
        .expect(200);
      expect(res.headers['content-disposition']).toMatch(
        /atol-whatsapp-response-\d{8}-\d{4}\.xlsx/,
      );
      expect(res.headers['x-export-rows']).toBe('5');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body as never);
      expect(wb.worksheets).toHaveLength(2);
      expect(wb.worksheets[1]?.rowCount).toBe(6);
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'EXPORT', entity: 'WaResponseReport' },
        orderBy: { at: 'desc' },
      });
      expect(audit?.after).toMatchObject({ report: 'wa-response', format: 'xlsx', rows: 5 });
      const onlyReport = await staff.make({
        name: 'Rep NoExport',
        roles: [await staff.role(['wa.report'])],
      });
      await onlyReport.call.get(`/reports/wa-response?${DAY}`).expect(200);
      await onlyReport.call.get(`/reports/wa-response/export?${DAY}`).expect(403);
    });
  });

  describe('US-M13-13 app adoption', () => {
    let before: { brokers: number; withApp: number; active30: number; phoneOnly: number };

    async function broker(
      branchId: string,
      name: string,
      opts: {
        type?: 'BROKER' | 'BROKER_OWNER' | 'OWNER';
        device?: { daysAgo: number; revoked?: boolean; flavor?: string };
      },
    ) {
      const v = await prisma.vendor.create({
        data: {
          type: opts.type ?? 'BROKER',
          firm: `E2E-ADOPT-${sfx} ${name}`,
          status: 'ACTIVE',
          onboardingBranchId: branchId,
        },
      });
      vendorIds.push(v.id);
      const mobile = `7${Math.floor(100000000 + Math.random() * 899999999)}`;
      const vc = await prisma.vendorContact.create({
        data: { vendorId: v.id, name: `Contact ${name}`, mobile, isPrimary: true },
      });
      if (opts.device) {
        const u = await prisma.user.create({
          data: { type: 'VENDOR', vendorContactId: vc.id, mobile },
        });
        userIds.push(u.id);
        await prisma.device.create({
          data: {
            userId: u.id,
            deviceId: `e2e-${randomBytes(4).toString('hex')}`,
            platform: 'ANDROID',
            appFlavor: opts.device.flavor ?? 'partner',
            lastSeenAt: new Date(Date.now() - opts.device.daysAgo * 86_400_000),
            revokedAt: opts.device.revoked ? new Date() : null,
          },
        });
      }
      return { v, mobile };
    }

    it('counts brokers with app, active in 30 days and phone-only by branch', async () => {
      const get = async () => {
        const r = await rm.call.get('/reports/app-adoption').expect(200);
        return r.body as {
          activeDays: number;
          totals: typeof before;
          byBranch: {
            branchId: string;
            brokers: number;
            withApp: number;
            active30: number;
            phoneOnly: number;
          }[];
        };
      };
      const b0 = await get();
      before = b0.totals;
      const m0 = b0.byBranch.find((b) => b.branchId === mum.id) ?? {
        brokers: 0,
        withApp: 0,
        active30: 0,
        phoneOnly: 0,
      };
      await broker(mum.id, 'active', { device: { daysAgo: 5 } });
      await broker(mum.id, 'stale', { device: { daysAgo: 45 } });
      await broker(mum.id, 'none', {});
      await broker(mum.id, 'revoked', { device: { daysAgo: 1, revoked: true } });
      await broker(mum.id, 'staffapp', { device: { daysAgo: 1, flavor: 'team' } });
      await broker(mum.id, 'owner', { type: 'OWNER', device: { daysAgo: 1 } });
      await broker(other.id, 'otherregion', {});
      const b1 = await get();
      expect(b1.activeDays).toBe(30);
      const m1 = b1.byBranch.find((b) => b.branchId === mum.id);
      expect(m1).toMatchObject({
        brokers: m0.brokers + 5,
        withApp: m0.withApp + 2,
        active30: m0.active30 + 1,
        phoneOnly: m0.phoneOnly + 4,
      });
      // the RM does not see the other region
      expect(b1.byBranch.some((b) => b.branchId === other.id)).toBe(false);
      expect(b1.totals.brokers).toBe(before.brokers + 5);
      const co = await companyUser('Adopt Company', ['quotes.adoption', 'reports.export']);
      const all = await co.call.get('/reports/app-adoption').expect(200);
      expect(all.body.byBranch.some((b: { branchId: string }) => b.branchId === other.id)).toBe(
        true,
      );
    });

    it('lists the phone-only brokers behind the count, masks numbers without finder.contact', async () => {
      const r = await rm.call
        .get(`/reports/app-adoption/phone-only?q=E2E-ADOPT-${sfx}&pageSize=50`)
        .expect(200);
      const names = r.body.data.map((d: { firm: string }) =>
        d.firm.replace(`E2E-ADOPT-${sfx} `, ''),
      );
      expect(names.sort()).toEqual(['none', 'revoked', 'staffapp', 'stale']);
      const by = (n: string) => r.body.data.find((d: { firm: string }) => d.firm.endsWith(n));
      expect(by('stale')).toMatchObject({ state: 'INACTIVE_30D', phoneMasked: false });
      expect(by('none')).toMatchObject({ state: 'NO_APP' });
      expect(by('none').phone).toMatch(/^7\d{9}$/);
      const only = await rm.call
        .get(`/reports/app-adoption/phone-only?q=E2E-ADOPT-${sfx}&state=INACTIVE_30D`)
        .expect(200);
      expect(only.body.meta.total).toBe(1);

      const masked = await companyUser('Adopt NoContact', ['quotes.adoption', 'reports.export']);
      const m = await masked.call
        .get(`/reports/app-adoption/phone-only?q=E2E-ADOPT-${sfx}&pageSize=50`)
        .expect(200);
      const row = m.body.data.find((d: { firm: string }) => d.firm.endsWith('none'));
      expect(row.phoneMasked).toBe(true);
      expect(row.phone).toMatch(/x/);
      expect(m.body.data.some((d: { firm: string }) => d.firm.endsWith('otherregion'))).toBe(true);
      expect(r.body.data.some((d: { firm: string }) => d.firm.endsWith('otherregion'))).toBe(false);
    });

    it('exports the phone-only list, audited with whether numbers were included', async () => {
      const res = await rm.call
        .get(`/reports/app-adoption/phone-only/export?q=E2E-ADOPT-${sfx}`)
        .buffer(true)
        .parse(binary as never)
        .expect(200);
      expect(res.headers['x-export-rows']).toBe('4');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body as never);
      expect(wb.worksheets[0]?.rowCount).toBe(5);
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'EXPORT', entity: 'AdoptionReport' },
        orderBy: { at: 'desc' },
      });
      expect(audit?.after).toMatchObject({
        report: 'app-adoption-phone-only',
        rows: 4,
        phonesIncluded: true,
      });
      const noExport = await staff.make({
        name: 'Adopt NoExport',
        roles: [await staff.role(['quotes.adoption'])],
      });
      await noExport.call.get('/reports/app-adoption').expect(200);
      await noExport.call.get('/reports/app-adoption/phone-only/export').expect(403);
      const ops = await staff.make({
        name: 'Adopt Ops',
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      await ops.call.get('/reports/app-adoption').expect(403);
      await ops.call.get('/reports/app-adoption/phone-only').expect(403);
    });
  });
});
