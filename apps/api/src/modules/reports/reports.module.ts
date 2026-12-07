import { Module } from '@nestjs/common';
import { EscalationQuery } from '../escalation/escalation-query.service';
import { ReportsController } from './reports.controller';
import { SlaReportExportService } from './sla-report-export.service';

/** Report exports that have no register of their own (SLA breach report, US-M07-11). */
@Module({
  controllers: [ReportsController],
  // EscalationQuery only needs the global Prisma and Scope services
  providers: [EscalationQuery, SlaReportExportService],
})
export class ReportsModule {}
