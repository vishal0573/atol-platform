import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { RedisService } from '../../common/redis/redis.service';
import { REPORT_TZ } from '../analytics/domain/period';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import type { WaResponseListQueryDto } from './dto/wa-response.dto';
import { acquireExport } from './export-guard';
import { WaResponseReportService } from './wa-response-report.service';

/** Excel of the WhatsApp response report (US-M17-10): the same figures, scope and filters as the screen; audited as EXPORT. */
@Injectable()
export class WaResponseExportService {
  constructor(
    private readonly report: WaResponseReportService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly i18n: I18nService,
  ) {}

  async export(q: WaResponseListQueryDto, user: AuthUser) {
    const release = await acquireExport(this.redis, user);
    try {
      const tr = (k: string) =>
        this.i18n.translate(`reports.waresp.${k}`, { lang: user.language }) as string;
      const [rep, list] = await Promise.all([
        this.report.report(q, user),
        this.report.exportRows(q, user),
      ]);
      const fmt = (d: Date | string | null) =>
        d ? formatInTimeZone(new Date(d), REPORT_TZ, 'dd-MM-yyyy hh:mm a') : '';
      const wb = new ExcelJS.Workbook();
      const head = [
        tr('col.conversations'),
        tr('col.median'),
        tr('col.pct_within'),
        tr('col.unanswered'),
        tr('col.replied'),
      ];
      const line = (r: (typeof rep)['totals']) => [
        r.conversations,
        r.medianFirstReplyMin,
        r.pctWithinTimer,
        r.unanswered,
        r.replied,
      ];
      const sum = wb.addWorksheet(tr('sheet.summary'));
      sum.addRow([`${tr('period')}: ${rep.period.from} - ${rep.period.to}`]);
      sum.addRow([tr('col.name'), ...head]).font = { bold: true };
      sum.addRow([tr('total'), ...line(rep.totals)].map(safeCell));
      for (const r of rep.byBranch)
        sum.addRow([`${tr('branch')}: ${r.name ?? tr('none')}`, ...line(r)].map(safeCell));
      for (const r of rep.byPerson)
        sum.addRow([`${tr('person')}: ${r.name ?? tr('none')}`, ...line(r)].map(safeCell));
      sum.getColumn(1).width = 36;
      for (let i = 2; i <= 6; i++) sum.getColumn(i).width = 20;
      const cv = wb.addWorksheet(tr('sheet.conversations'));
      cv.addRow([
        tr('col.vendor'),
        tr('col.contact'),
        tr('col.branch'),
        tr('col.person'),
        tr('col.started'),
        tr('col.due'),
        tr('col.replied_at'),
        tr('col.reply_min'),
        tr('col.outcome'),
      ]).font = { bold: true };
      for (const r of list.data)
        cv.addRow(
          [
            r.vendorFirm ?? '',
            r.contactName ?? r.contactPhoneMasked,
            r.branch?.name ?? '',
            r.assignedTo?.name ?? '',
            fmt(r.startedAt),
            fmt(r.firstResponseDueAt),
            fmt(r.firstRespondedAt),
            r.replyMin,
            tr(`outcome.${r.outcome}`),
          ].map(safeCell),
        );
      [28, 24, 20, 20, 20, 20, 20, 16, 16].forEach((w, i) => (cv.getColumn(i + 1).width = w));
      cv.views = [{ state: 'frozen', ySplit: 1 }];
      const buffer = await toBuffer(wb);
      await this.audit.record({
        action: 'EXPORT',
        entity: 'WaResponseReport',
        entityId: null,
        reason: `WhatsApp response report export (xlsx), ${list.meta.total} conversations`,
        after: {
          report: 'wa-response',
          format: 'xlsx',
          rows: list.data.length,
          conversations: rep.totals.conversations,
          filters: Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)),
        },
      });
      return {
        buffer,
        rows: list.data.length,
        filename: `atol-whatsapp-response-${formatInTimeZone(new Date(), REPORT_TZ, 'yyyyMMdd-HHmm')}.xlsx`,
      };
    } finally {
      await release();
    }
  }
}
