import { Module } from '@nestjs/common';
import { RequirementsModule } from '../requirements/requirements.module';
import { SecretBox } from '../email/secret-box';
import { LegacyAccessLogService } from './legacy-access-log.service';
import { LegacyGateway } from './legacy-gateway';
import { LegacyInboundService } from './legacy-inbound.service';
import { LegacyKeyGuard } from './legacy-key.guard';
import { LegacyOutboundService } from './legacy-outbound.service';
import { LegacyReadService } from './legacy-read.service';
import { LegacySyncService } from './legacy-sync.service';
import { LegacyTokensService } from './legacy-tokens.service';
import { LegacyValidateService } from './legacy-validate.service';
import {
  LegacyAdminController,
  LegacyIntegrationController,
  PlacementTokensController,
} from './legacy.controller';
import { LegacyConfig } from './legacy.config';
import { LegacyJobs } from './legacy-jobs.service';

/**
 * Token issue, the pieces `PlacementsModule` needs (kept free of placement imports so the two modules never form a cycle).
 */
@Module({
  providers: [LegacyConfig, SecretBox, LegacyTokensService],
  exports: [LegacyConfig, SecretBox, LegacyTokensService],
})
export class LegacyCoreModule {}

/** Phase 3 legacy integration (M15 US-M15-06 to 10, ADR-009): token validation API, sync with retries, file fallback, monitor. */
@Module({
  imports: [LegacyCoreModule, RequirementsModule],
  controllers: [LegacyIntegrationController, LegacyAdminController, PlacementTokensController],
  providers: [
    LegacyAccessLogService,
    LegacyKeyGuard,
    LegacyValidateService,
    LegacyGateway,
    LegacyInboundService,
    LegacyOutboundService,
    LegacySyncService,
    LegacyReadService,
    LegacyJobs,
  ],
  exports: [LegacySyncService],
})
export class LegacyModule {}
