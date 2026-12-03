import { Module } from '@nestjs/common';
import { AiCoreModule } from '../ai/ai-core.module';
import { FollowupsModule } from '../followups/followups.module';
import { MatchingModule } from '../supply/matching/matching.module';
import { AiExtrasController } from './ai-extras.controller';
import { AskService } from './ask.service';
import { OutlookService } from './outlook.service';
import { PromisesService } from './promises.service';
import { VendorSuggestService } from './vendor-suggest.service';

/** AI Phase 2 extras (ATOL-621): vendor suggestions, plain-language questions, promise tracking, rate outlook. */
@Module({
  imports: [AiCoreModule, FollowupsModule, MatchingModule],
  controllers: [AiExtrasController],
  providers: [VendorSuggestService, AskService, PromisesService, OutlookService],
})
export class AiExtrasModule {}
