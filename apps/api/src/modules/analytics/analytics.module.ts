import { Module } from '@nestjs/common';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsCoreModule } from './analytics-core.module';

/** M20 analytics endpoints (ATOL-515 / 520 / 527 API): funnels, vehicle share, lost business, targets, cost report. */
@Module({
  imports: [AnalyticsCoreModule, WhatsAppModule],
  controllers: [AnalyticsController],
})
export class AnalyticsModule {}
