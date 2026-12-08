import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { RedisService } from '../../common/redis/redis.service';
import { REPORT_TZ } from '../analytics/domain/period';
import { EscalationQuery } from '../escalation/escalation-query.service';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import { EXPORT_MAX_CONCURRENT, EXPORT_MAX_ROWS } from '../registers/registers.service';
import type { SlaReportQueryDto } from '../tasks/dto/tasks.dto';

type SlaReport = Awaited<ReturnType<EscalationQuery['slaReport']>>;

/**
 * Excel export of the SLA breach report (US-M07-11 acceptance criterion 4). It reuses the report query, so data scope and
 * the own-only rule for Ops and Marketing are exactly those of the screen; the export rules are those of the register
 * exports (`reports.export`, at most 3 at a time per user, audited as EXPORT).
 */
@Injectable()
export class SlaReportExportService {
  constructor(
    private readonly query: EscalationQuery,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly i18n: I18nService,
  ) {}

  private async acquire(user: AuthUser): Promise<() => Promise<void>> {
    const key = `exports:running:${user.id}`; // the same counter as the register exports
    const n = await this.redis.cache.incr(key).catch(() => 1);
    await this.redis.cache.expire(key, 600).catch(() => undefined);
    if (n > EXPORT_MAX_CONCURRENT) {
      await this.redis.cache.decr(key).catch(() => undefined);
      throw new AppException('EXPORT_LIMIT_REACHED', { max: EXPORT_MAX_CONCURRENT });
    }
    return async () => {
      await this.redis.cache.decr(key).catch(() => undefined);
    };
  }

  private build(report: SlaReport, user: AuthUser): Promise<Buffer> {
    const tr = (key: string) =>
      this.i18n.translate(`sla.export.${key}`, { lang: user.language }) as string;
    const wb = new ExcelJS.Workbook();
    const fmt = (iso: string) => formatInTimeZone(new Date(iso), REPORT_TZ, 'dd-MM-yyyy HH:mm');

    const sum = wb.addWorksheet(tr('sheet.summary'));
    sum.addRow([
      `${tr('period')}: ${fmt(report.period.from)} - ${fmt(report.period.to)}${report.scope === 'OWN' ? ` (${tr('scope_own')})` : ''}`,
    ]);
    sum.addRow([
      tr('col.branch'),
      tr('col.level'),
      tr('col.count'),
      tr('col.avg_delay'),
      tr('col.paused'),
    ]).font = { bold: true };
    for (const g of report.data)
      sum.addRow([g.branchName, g.level, g.count, g.avgDelayMin, g.pausedMin].map(safeCell));
    [28, 18, 12, 22, 20].forEach((w, i) => (sum.getColumn(i + 1).width = w));
    sum.views = [{ state: 'frozen', ySplit: 2 }];

    const names = new Map(report.data.map((g) => [g.branchId, g.branchName]));
    const br = wb.addWorksheet(tr('sheet.breaches'));
    br.addRow([
      tr('col.fired_at'),
      tr('col.branch'),
      tr('col.level'),
      tr('col.reason'),
      tr('col.task_type'),
      tr('col.delay'),
    ]).font = { bold: true };
    for (const i of report.items)
      br.addRow(
        [
          fmt(i.firedAt),
          names.get(i.branchId) ?? '',
          i.level,
          i.reason,
          i.taskType,
          i.delayMin,
        ].map(safeCell),
      );
    [18, 28, 12, 22, 22, 14].forEach((w, i) => (br.getColumn(i + 1).width = w));
    br.views = [{ state: 'frozen', ySplit: 1 }];
    return toBuffer(wb);
  }

  async export(q: SlaReportQueryDto, user: AuthUser) {
    const release = await this.acquire(user);
    try {
      // the Breaches sheet lists every breach of the filter (the screen shows the latest 50); more than the register
      // export cap is refused, never cut
      const report = await this.query.slaReport(q, user, EXPORT_MAX_ROWS + 1);
      if (report.totals.count > EXPORT_MAX_ROWS)
        throw new AppException('EXPORT_TOO_LARGE', { max: EXPORT_MAX_ROWS });
      const buffer = await this.build(report, user);
      await this.audit.record({
        action: 'EXPORT',
        entity: 'SlaReport',
        entityId: null,
        reason: `SLA report export (xlsx), ${report.totals.count} breaches`,
        after: {
          report: 'sla-report',
          format: 'xlsx',
          rows: report.items.length,
          breaches: report.totals.count,
          scope: report.scope,
          filters: Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)),
        },
      });
      return {
        buffer,
        rows: report.items.length,
        filename: `atol-sla-report-${formatInTimeZone(new Date(), REPORT_TZ, 'yyyyMMdd-HHmm')}.xlsx`,
      };
    } finally {
      await release();
    }
  }
}
