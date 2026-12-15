import { Global, Module } from '@nestjs/common';
import { FeatureFlagsController, ScopeRequestsController } from './feature-flags.controller';
import { FeatureFlagsService } from './feature-flags.service';
import { SecretBox } from '../email/secret-box';
import { IntegrationSettingsService } from './integration-settings.service';
import { IntegrationsService } from './integrations.service';
import { ScopeRequestsService } from './scope-requests.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

/** Runtime configuration (M16). `SettingsService` is global: inject it anywhere a timer, limit or min-version is needed. */
@Global()
@Module({
  controllers: [SettingsController, FeatureFlagsController, ScopeRequestsController],
  providers: [
    SettingsService,
    FeatureFlagsService,
    ScopeRequestsService,
    IntegrationsService,
    // loads admin-saved integration values into the config overlay in every process (D-114)
    SecretBox,
    IntegrationSettingsService,
  ],
  exports: [SettingsService, IntegrationsService, IntegrationSettingsService, SecretBox],
})
export class ConfigAdminModule {}
