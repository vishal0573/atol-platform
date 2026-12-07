import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp } from './helpers';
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
