import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { ANALYTICS_QUEUE } from './analytics.constants';
import { RefreshService } from './refresh.service';
import { RefreshWorker } from './refresh.worker';

/** Materialized-view refresh job (ATOL-520). Imported by the API (`AnalyticsModule`) and by the standalone worker. */
@Module({
  imports: [QueueModule, BullModule.registerQueue({ name: ANALYTICS_QUEUE })],
  providers: [RefreshService, RefreshWorker],
  exports: [RefreshService],
})
export class AnalyticsRefreshModule {}
