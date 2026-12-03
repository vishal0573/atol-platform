import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { AiController, EnquiryParseController } from './ai.controller';
import { AiCoreModule } from './ai-core.module';
import { AiSettingsService } from './ai-settings.service';
import { BriefingService } from './briefing.service';
import { EmailAiJobs } from './email-ai-jobs.service';

/** M19 AI assistance (ATOL-510 to 512, 524): HTTP API, daily briefing, and the email and AI background jobs. */
@Module({
  imports: [AiCoreModule, AuthModule, EmailModule, RequirementsModule],
  controllers: [AiController, EnquiryParseController],
  providers: [AiSettingsService, BriefingService, EmailAiJobs],
  exports: [BriefingService],
})
export class AiModule {}
