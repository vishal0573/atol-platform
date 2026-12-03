import { Module } from '@nestjs/common';
import { AnalyticsCoreModule } from '../analytics/analytics-core.module';
import { RatesModule } from '../rates/rates.module';
import { RegistersModule } from '../registers/registers.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { DashboardsController } from './dashboards.controller';
import { DashboardsService } from './dashboards.service';

/** M13 role dashboards (ATOL-515). */
@Module({
  imports: [AnalyticsCoreModule, RegistersModule, RatesModule, WhatsAppModule],
  controllers: [DashboardsController],
  providers: [DashboardsService],
})
export class DashboardsModule {}
