import { Module } from '@nestjs/common';
import { AnalyticsCoreModule } from '../analytics/analytics-core.module';
import { DrilldownController } from './drilldown.controller';
import { DrilldownService } from './drilldown.service';
import { TrendService } from './trend.service';

/** M20 drill-down, heatmaps and trend alerts (ATOL-609 / 610). */
@Module({
  imports: [AnalyticsCoreModule],
  controllers: [DrilldownController],
  providers: [DrilldownService, TrendService],
  exports: [DrilldownService, TrendService],
})
export class DrilldownModule {}
