import { Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { LoggerModule } from 'nestjs-pino';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.service';
import { AppConfigModule } from './config/config.module';
import { AnalyticsRefreshModule } from './modules/analytics/analytics-refresh.module';
import { ConfigAdminModule } from './modules/config/config-admin.module';
import { MessagingModule } from './modules/messaging/messaging.module';

/** Standalone worker process (PM2 app `atol-worker`): queue consumers only, no HTTP. Add new queue modules here. */
@Module({
  imports: [
    AppConfigModule,
    ClsModule.forRoot({ global: true }),
    LoggerModule.forRoot({ pinoHttp: { autoLogging: false } }),
    RedisModule,
    PrismaModule,
    ConfigAdminModule, // global SettingsService (SMS fallback, message limits)
    MessagingModule,
    AnalyticsRefreshModule,
  ],
})
export class WorkerModule {}
