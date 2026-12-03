import { Global, Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

/** Runtime configuration (M16). `SettingsService` is global: inject it anywhere a timer, limit or min-version is needed. */
@Global()
@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class ConfigAdminModule {}
