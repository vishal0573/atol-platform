import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { randomBytes, randomUUID } from 'node:crypto';
import { createApp } from './helpers';
import { ExcelJS } from '../src/modules/imports/excel-io';
import { PermStaff } from './perm-staff';

/** US-M07-11 criterion 4: Excel export of the SLA breach report, same scope rules as the report, audited. */
describe('SLA report export (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
  });
  afterAll(async () => {
    await staff.cleanup();
    await app.close();
  });

  const binary = (
    res: NodeJS.ReadableStream,
    cb: (err: Error | null, body: Buffer) => void,
  ): void => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  };

  it('returns an xlsx for the report permission plus reports.export, audited, with the report filters', async () => {
    const zh = await staff.make({
      name: 'SlaX ZH',
      roles: ['ZONAL_HEAD'],
      vertical: 'OPERATIONS',
      scopeType: 'ZONE',
      levelRank: 6,
    });
    const res = await zh.call
      .get('/reports/sla/export?level=1')
      .buffer(true)
      .parse(binary as never)
      .expect(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['content-disposition']).toMatch(/atol-sla-report-\d{8}-\d{4}\.xlsx/);
    expect(res.headers['x-export-rows']).toBeDefined();
    expect((res.body as Buffer).subarray(0, 2).toString()).toBe('PK'); // a zip container
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'EXPORT', entity: 'SlaReport' },
      orderBy: { at: 'desc' },
    });
    expect(audit?.after).toMatchObject({ report: 'sla-report', format: 'xlsx', scope: 'SCOPE' });

    await zh.call.get('/reports/sla/export?level=9').expect(422);
    await zh.call.get('/reports/sla/export?from=2020-01-01&to=2026-01-01').expect(422);
  });

  it('lists every breach on the Breaches sheet, not only the latest 50 shown on screen', async () => {
    const ops = await staff.make({
      name: 'SlaX Many',
      roles: ['OPS_EXEC'],
      vertical: 'OPERATIONS',
    });
    const N = 55;
    const ids = Array.from({ length: N }, () => randomUUID());
    await prisma.task.createMany({
      data: ids.map((id) => ({
        id,
        type: 'BRANCH_ACK' as const,
        assigneeId: ops.employeeId,
        branchId: ops.branchId,
        status: 'OPEN' as const,
        dueAt: new Date(Date.now() - 3_600_000),
        policy: { v: 1, kind: 'PLACEMENT', clock: 'WALL', ackMin: 10, levels: [] },
      })),
    });
    await prisma.taskEscalation.createMany({
      data: ids.map((taskId) => ({
        taskId,
        level: 1,
        reason: 'ACK_OVERDUE' as const,
        targetEmployeeId: ops.employeeId,
        jobId: `e2e-${randomBytes(6).toString('hex')}`,
      })),
    });
    try {
      const screen = await ops.call.get('/escalations/sla-report').expect(200);
      expect(screen.body.items).toHaveLength(50);
      expect(screen.body.totals.count).toBeGreaterThanOrEqual(N);
      const res = await ops.call
        .get('/reports/sla/export')
        .buffer(true)
        .parse(binary as never)
        .expect(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body as never);
      const sheet = wb.worksheets[1]!;
      expect(sheet.rowCount - 1).toBe(screen.body.totals.count);
      expect(Number(res.headers['x-export-rows'])).toBe(screen.body.totals.count);
    } finally {
      await prisma.taskEscalation.deleteMany({ where: { taskId: { in: ids } } });
      await prisma.task.deleteMany({ where: { id: { in: ids } } }).catch(() => undefined);
    }
  });

  it('is own-only for Ops, and needs both codes', async () => {
    const ops = await staff.make({ name: 'SlaX Ops', roles: ['OPS_EXEC'], vertical: 'OPERATIONS' });
    await ops.call
      .get('/reports/sla/export')
      .buffer(true)
      .parse(binary as never)
      .expect(200);
    expect(
      (
        await prisma.auditLog.findFirst({
          where: { action: 'EXPORT', entity: 'SlaReport' },
          orderBy: { at: 'desc' },
        })
      )?.after,
    ).toMatchObject({ scope: 'OWN' });

    const onlyReport = await staff.make({
      name: 'SlaX NoExport',
      roles: [await staff.role(['tasks.sla_report', 'tasks.view'])],
      vertical: 'OPERATIONS',
    });
    await onlyReport.call.get('/reports/sla/export').expect(403);
    await onlyReport.call.get('/escalations/sla-report').expect(200);
    const onlyExport = await staff.make({
      name: 'SlaX NoReport',
      roles: [await staff.role(['reports.export', 'tasks.view'])],
      vertical: 'OPERATIONS',
    });
    await onlyExport.call.get('/reports/sla/export').expect(403);
  });
});
