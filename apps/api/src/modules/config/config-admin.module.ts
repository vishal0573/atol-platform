import { Global, Module } from '@nestjs/common';
import { FeatureFlagsController, ScopeRequestsController } from './feature-flags.controller';
import { FeatureFlagsService } from './feature-flags.service';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { ScopeRequestsService } from './scope-requests.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

/** Runtime configuration (M16). `SettingsService` is global: inject it anywhere a timer, limit or min-version is needed. */
@Global()
@Module({
  controllers: [
    SettingsController,
    FeatureFlagsController,
    ScopeRequestsController,
    IntegrationsController,
  ],
  providers: [SettingsService, FeatureFlagsService, ScopeRequestsService, IntegrationsService],
  exports: [SettingsService],
})
export class ConfigAdminModule {}
