import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { AnalyticsCoreModule } from '../analytics/analytics-core.module';
import { AuthModule } from '../auth/auth.module';
import { DrilldownModule } from '../drilldown/drilldown.module';
import { RegistersModule } from '../registers/registers.module';
import { ScorecardsModule } from '../scorecards/scorecards.module';
import { AnalyticsJobsWorker } from './analytics-jobs.worker';
import { reportMailerProvider } from './report-mailer';
import { ReportsSchedulerController } from './reports-scheduler.controller';
import { REPORT_QUEUE, ReportsSchedulerService } from './reports-scheduler.service';

/** Scheduled reports and the analytics background jobs (ATOL-601 nightly, ATOL-607, ATOL-610). */
@Module({
  imports: [
    QueueModule,
    BullModule.registerQueue({ name: REPORT_QUEUE }),
    AuthModule,
    AnalyticsCoreModule,
    RegistersModule,
    ScorecardsModule,
    DrilldownModule,
  ],
  controllers: [ReportsSchedulerController],
  providers: [reportMailerProvider, ReportsSchedulerService, AnalyticsJobsWorker],
  exports: [ReportsSchedulerService],
})
export class ReportsSchedulerModule {}
