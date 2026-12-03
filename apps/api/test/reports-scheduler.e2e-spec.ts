import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AccessService } from '../src/modules/auth/access.service';
import { SettingsService } from '../src/modules/config/settings.service';
import { REPORT_MAILER, ReportMail } from '../src/modules/reports-scheduler/report-mailer';
import { ReportsSchedulerService } from '../src/modules/reports-scheduler/reports-scheduler.service';
import { configureApp } from '../src/setup-app';
import {
  AnalyticsFixture,
  buildAnalyticsFixture,
  cleanupFixtureUsers,
  customRole,
  userAt,
} from './analytics-fixture';
import { ADMIN, Session, bearer, login } from './helpers';

/** Sprint 6: scheduled reports (ATOL-607). A fake mailer records every mail, so contents and attachments can be checked. */
describe('Scheduled reports (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: AnalyticsFixture;
  let owner: Session;
  let outsider: Session;
  let roleFull: string;
  let roleNoExport: string;
  let roleNoPerm: string;
  const mails: ReportMail[] = [];
  const scheduleIds: string[] = [];
  // the run day is 1 Nov 2026 IST, so "lastMonth" is October (the fixture month)
  const NOW = new Date('2026-11-01T05:00:00Z');

  const http = () => request(app.getHttpServer());
  const post = (s: Session, path: string, body: object = {}) =>
    http().post(`/api/v1${path}`).set(bearer(s)).send(body);

  const fakeMailer = {
    enabled: true,
    async send(mail: ReportMail) {
      mails.push(mail);
    },
  };

  const mailOf = (email: string) => mails.filter((m) => m.to === email);
  const emailOf = async (userIdentifier: { identifier: string }) => userIdentifier.identifier;

  const body = (over: Record<string, unknown> = {}) => ({
    name: `Weekly enquiries ${fx.sfx}`,
    report: 'register.enquiries',
    frequency: 'WEEKLY',
    weekday: 1,
    time: '08:00',
    window: 'lastMonth',
    roles: [roleFull, roleNoExport, roleNoPerm],
    ...over,
  });

  const attachedRows = async (mail: ReportMail): Promise<string[][]> => {
    const att = mail.attachments?.[0];
    expect(att).toBeDefined();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(att?.content as never);
    const rows: string[][] = [];
    wb.worksheets[0]?.eachRow((r) =>
      rows.push((r.values as unknown[]).slice(1).map((v) => String(v ?? ''))),
    );
    return rows;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(REPORT_MAILER)
      .useValue(fakeMailer)
      .compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    fx = await buildAnalyticsFixture(app);
    roleFull = await customRole(app, fx, 'RF', [
      'reports.schedule',
      'reports.registers',
      'reports.export',
      'analytics.funnels',
    ]);
    roleNoExport = await customRole(app, fx, 'RN', ['reports.registers']);
    roleNoPerm = await customRole(app, fx, 'RP', ['analytics.funnels']);
    owner = await login(app, await userAt(app, fx, fx.branchA, roleFull));
    outsider = await login(
      app,
      await userAt(app, fx, fx.branchA, await customRole(app, fx, 'OT', ['reports.registers'])),
    );
  }, 180_000);

  afterAll(async () => {
    await prisma.reportSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
    await cleanupFixtureUsers(app, fx);
    await app.close();
  });

  it('creates a schedule with a readable cadence and validates roles, report and permissions', async () => {
    await post(outsider, '/report-schedules', body()).expect(403);
    await post(owner, '/report-schedules', body({ roles: ['NOT_A_ROLE'] })).expect(422);
    await post(owner, '/report-schedules', body({ report: 'register.nothing' })).expect(422);
    await post(owner, '/report-schedules', body({ time: '25:61' })).expect(422);
    const res = await post(owner, '/report-schedules', body()).expect(201);
    scheduleIds.push(res.body.id);
    expect(res.body.cron).toBe('0 8 * * 1');
    expect(res.body.timezone).toBe('Asia/Kolkata');
    expect(res.body.cadence).toEqual({ frequency: 'WEEKLY', time: '08:00', weekday: 1 });
    const audit = await prisma.auditLog.count({
      where: { entity: 'ReportSchedule', entityId: res.body.id, action: 'CREATE' },
    });
    expect(audit).toBe(1);
    const kinds = await http().get('/api/v1/report-schedules/kinds').set(bearer(owner)).expect(200);
    expect(kinds.body.data.map((k: { key: string }) => k.key)).toContain('register.enquiries');
    // the roles of other users' schedules are not visible to a user without company scope
    const mine = await http().get('/api/v1/report-schedules').set(bearer(owner)).expect(200);
    expect(mine.body.data.map((s: { id: string }) => s.id)).toContain(res.body.id);
    const theirs = await http()
      .get('/api/v1/report-schedules')
      .set(bearer(await login(app, await userAt(app, fx, fx.branchB, roleFull))))
      .expect(200);
    expect(theirs.body.data.map((s: { id: string }) => s.id)).not.toContain(res.body.id);
  });

  it('sends each recipient a report built with their own permissions and scope, once per slot', async () => {
    const full = await userAt(app, fx, fx.branchA, roleFull);
    const noExport = await userAt(app, fx, fx.branchA, roleNoExport);
    const noPerm = await userAt(app, fx, fx.branchA, roleNoPerm);
    const otherBranch = await userAt(app, fx, fx.branchB, roleFull);
    const sched = (
      await post(owner, '/report-schedules', body({ name: `Month ${fx.sfx}` })).expect(201)
    ).body;
    scheduleIds.push(sched.id);
    mails.length = 0;

    const svc = app.get(ReportsSchedulerService);
    const slot = 'job-test-slot-1';
    const run = await svc.runSchedule(sched.id, slot, NOW);
    expect(run.duplicate).toBe(false);
    expect(run.failed).toBe(0);

    const fullMail = mailOf(await emailOf(full));
    expect(fullMail).toHaveLength(1);
    expect(fullMail[0]?.subject).toContain(`Month ${fx.sfx}`);
    expect(fullMail[0]?.subject).toContain('2026-10-01 - 2026-10-31');
    expect(fullMail[0]?.attachments).toHaveLength(1);
    const rowsA = await attachedRows(fullMail[0] as ReportMail);
    expect(rowsA.length).toBeGreaterThan(3);
    expect(rowsA.join('|')).not.toMatch(/margin|client rate|sell rate/i);

    const noExportMail = mailOf(await emailOf(noExport));
    expect(noExportMail).toHaveLength(1);
    expect(noExportMail[0]?.attachments ?? []).toHaveLength(0);
    expect(noExportMail[0]?.text).toMatch(/cannot export/);

    expect(mailOf(await emailOf(noPerm))).toHaveLength(0);

    // another branch: the same schedule, but only that branch's three enquiries
    const otherMail = mailOf(await emailOf(otherBranch));
    expect(otherMail).toHaveLength(1);
    expect(otherMail[0]?.text).toContain('3 rows');
    const rowsB = await attachedRows(otherMail[0] as ReportMail);
    expect(rowsB.length).toBeLessThan(rowsA.length);
    expect(JSON.stringify(rowsB)).not.toContain(fx.enquiryNumbers[0] as string);

    const runRow = await prisma.reportRun.findFirstOrThrow({
      where: { scheduleId: sched.id, slot },
    });
    const detail = runRow.detail as { status: string; reason?: string }[];
    expect(detail.some((d) => d.status === 'SKIPPED' && d.reason === 'NO_PERMISSION')).toBe(true);

    // same slot again: no mail, the first run is returned
    const before = mails.length;
    const dup = await svc.runSchedule(sched.id, slot, NOW);
    expect(dup.duplicate).toBe(true);
    expect(dup.runId).toBe(run.runId);
    expect(mails.length).toBe(before);
    expect(await prisma.reportRun.count({ where: { scheduleId: sched.id } })).toBe(1);
  });

  it('runs on demand, lists the run log, and stops after the schedule is deactivated', async () => {
    const sched = (
      await post(
        owner,
        '/report-schedules',
        body({ name: `Now ${fx.sfx}`, roles: [roleNoExport] }),
      ).expect(201)
    ).body;
    scheduleIds.push(sched.id);
    const noExport = await userAt(app, fx, fx.branchA, roleNoExport);
    mails.length = 0;
    const r = await post(owner, `/report-schedules/${sched.id}/run`).expect(200);
    expect(r.body.sent).toBeGreaterThanOrEqual(1);
    expect(mailOf(await emailOf(noExport)).length).toBe(1);
    const log = await http()
      .get(`/api/v1/report-schedules/${sched.id}/runs`)
      .set(bearer(owner))
      .expect(200);
    expect(log.body.data).toHaveLength(1);
    expect(log.body.data[0].status).toBe('DONE');

    await http()
      .patch(`/api/v1/report-schedules/${sched.id}`)
      .set(bearer(owner))
      .send({ frequency: 'DAILY', time: '06:15' })
      .expect(200)
      .expect((res) => expect(res.body.cron).toBe('15 6 * * *'));
    await http().delete(`/api/v1/report-schedules/${sched.id}`).set(bearer(owner)).expect(200);
    mails.length = 0;
    const off = await app.get(ReportsSchedulerService).runSchedule(sched.id, 'job-after-off', NOW);
    expect(off.sent).toBe(0);
    expect(mails).toHaveLength(0);
    await http().get(`/api/v1/report-schedules/${sched.id}/runs`).set(bearer(outsider)).expect(403);
  });

  it('sends nothing while the email channel is switched off and sends league and funnel reports as text', async () => {
    const adminUser = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
    const principal = await app.get(AccessService).getJobPrincipal(adminUser.id);
    const settings = app.get(SettingsService);
    const sched = (
      await post(
        owner,
        '/report-schedules',
        body({ name: `Funnel ${fx.sfx}`, report: 'funnel.enquiries', roles: [roleFull] }),
      ).expect(201)
    ).body;
    scheduleIds.push(sched.id);
    mails.length = 0;
    await settings.set(principal as never, 'channel.email.enabled', false, { scope: 'GLOBAL' });
    try {
      const off = await app
        .get(ReportsSchedulerService)
        .runSchedule(sched.id, 'job-email-off', NOW);
      expect(off.sent).toBe(0);
      expect(mails).toHaveLength(0);
    } finally {
      await settings.set(principal as never, 'channel.email.enabled', true, { scope: 'GLOBAL' });
    }
    const on = await app.get(ReportsSchedulerService).runSchedule(sched.id, 'job-email-on', NOW);
    expect(on.sent).toBeGreaterThanOrEqual(1);
    const m = mails.find((x) => x.text.includes('received'));
    expect(m).toBeDefined();
    expect(m?.attachments ?? []).toHaveLength(0);
  });
});
