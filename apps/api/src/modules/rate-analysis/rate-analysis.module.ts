import { Module } from '@nestjs/common';
import { RateAnalysisController } from './rate-analysis.controller';
import { RateAnalysisService } from './rate-analysis.service';

/** M09 rate analysis and exceptions (ATOL-605); the historical import (ATOL-633) is an importer of the import centre. */
@Module({
  controllers: [RateAnalysisController],
  providers: [RateAnalysisService],
  exports: [RateAnalysisService],
})
export class RateAnalysisModule {}
