import { Module } from '@nestjs/common';
import { AnalyticsCoreModule } from '../analytics/analytics-core.module';
import { RatesModule } from '../rates/rates.module';
import { MatchingModule } from '../supply/matching/matching.module';
import { VendorFinderController } from './vendor-finder.controller';
import { VendorFinderService } from './vendor-finder.service';

/** M20 vendor finder (ATOL-521). */
@Module({
  imports: [AnalyticsCoreModule, RatesModule, MatchingModule],
  controllers: [VendorFinderController],
  providers: [VendorFinderService],
})
export class VendorFinderModule {}
