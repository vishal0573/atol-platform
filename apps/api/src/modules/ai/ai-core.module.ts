import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiFeaturesService } from './ai-features.service';
import { AiProviderRegistry } from './provider.registry';
import { EnquiryPrefillService } from './enquiry-prefill.service';

/** AI gateway without controllers: imported by the email module (triage, drafts) and by `AiModule` (API, briefing). */
@Module({
  providers: [AiService, AiProviderRegistry, EnquiryPrefillService, AiFeaturesService],
  exports: [AiService, AiProviderRegistry, EnquiryPrefillService, AiFeaturesService],
})
export class AiCoreModule {}
