import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { installConfigOverlay } from './config-overlay';
import { Env, validateEnv } from './env.schema';

// Admin-saved integration values override env values (D-114); patched once, before any provider reads config.
installConfigOverlay();

export type AppConfigService = ConfigService<Env, true>;

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
      envFilePath: ['.env'],
    }),
  ],
})
export class AppConfigModule {}
