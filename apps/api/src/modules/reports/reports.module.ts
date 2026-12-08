import { Module } from '@nestjs/common';
import { EscalationQuery } from '../escalation/escalation-query.service';
import { AdoptionExportService } from './adoption-export.service';
import { AdoptionReportService } from './adoption-report.service';
import { ReportsController } from './reports.controller';
import { SlaReportExportService } from './sla-report-export.service';
import { WaResponseExportService } from './wa-response-export.service';
import { WaResponseReportService } from './wa-response-report.service';

/** Report endpoints and exports that have no register of their own: SLA breach report (US-M07-11), WhatsApp response report (US-M17-10), app adoption (US-M13-13). */
@Module({
  controllers: [ReportsController],
  // EscalationQuery only needs the global Prisma and Scope services
  providers: [
    EscalationQuery,
    SlaReportExportService,
    WaResponseReportService,
    WaResponseExportService,
    AdoptionReportService,
    AdoptionExportService,
  ],
})
export class ReportsModule {}
