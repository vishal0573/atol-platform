import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { RedisService } from '../../common/redis/redis.service';
import { REPORT_TZ } from '../analytics/domain/period';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import { AdoptionReportService } from './adoption-report.service';
import type { AdoptionListQueryDto } from './dto/adoption.dto';
import { acquireExport } from './export-guard';

/**
 * Excel of the phone-only brokers for field visits (US-M13-13 criterion 4). Same scope as the report. Phone numbers are
 * personal data: the full number is written only for callers with `finder.contact` (as in the vendor finder), others get
 * the masked number. The audit entry says whether numbers were included.
 */
@Injectable()
export class AdoptionExportService {
  constructor(
    private readonly report: AdoptionReportService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly i18n: I18nService,
  ) {}

  async export(q: AdoptionListQueryDto, user: AuthUser) {
    const release = await acquireExport(this.redis, user);
    try {
      const tr = (k: string) =>
        this.i18n.translate(`reports.adoption.${k}`, { lang: user.language }) as string;
      const list = await this.report.exportRows(user, q);
      const fmt = (d: Date | null) =>
        d ? formatInTimeZone(new Date(d), REPORT_TZ, 'dd-MM-yyyy') : '';
      const full = user.permissions.has('finder.contact');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(tr('sheet.phone_only'));
      ws.addRow([
        tr('col.firm'),
        tr('col.code'),
        tr('col.branch'),
        tr('col.state'),
        tr('col.last_active'),
        tr('col.phone_quotes'),
        tr('col.last_quote'),
        tr('col.contact'),
        tr('col.phone'),
      ]).font = { bold: true };
      for (const r of list.data)
        ws.addRow(
          [
            r.firm,
            r.code ?? '',
            r.branch?.name ?? '',
            tr(`state.${r.state}`),
            fmt(r.lastAppActiveAt),
            r.phoneQuotes,
            fmt(r.lastPhoneQuoteAt),
            r.contactName ?? '',
            r.phone ?? '',
          ].map(safeCell),
        );
      [30, 14, 22, 24, 16, 14, 16, 24, 18].forEach((w, i) => (ws.getColumn(i + 1).width = w));
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      const buffer = await toBuffer(wb);
      await this.audit.record({
        action: 'EXPORT',
        entity: 'AdoptionReport',
        entityId: null,
        reason: `Phone-only brokers export (xlsx), ${list.data.length} rows`,
        after: {
          report: 'app-adoption-phone-only',
          format: 'xlsx',
          rows: list.data.length,
          phonesIncluded: full,
          filters: Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)),
        },
      });
      return {
        buffer,
        rows: list.data.length,
        filename: `atol-phone-only-brokers-${formatInTimeZone(new Date(), REPORT_TZ, 'yyyyMMdd-HHmm')}.xlsx`,
      };
    } finally {
      await release();
    }
  }
}
