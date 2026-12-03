import { Module } from '@nestjs/common';
import { AggregatesService } from './aggregates.service';
import { AnalyticsRefreshModule } from './analytics-refresh.module';
import { AnalyticsService } from './analytics.service';

/** Aggregate reads and funnel logic, shared by the analytics endpoints, dashboards and the vendor finder. */
@Module({
  imports: [AnalyticsRefreshModule],
  providers: [AggregatesService, AnalyticsService],
  exports: [AggregatesService, AnalyticsService, AnalyticsRefreshModule],
})
export class AnalyticsCoreModule {}
