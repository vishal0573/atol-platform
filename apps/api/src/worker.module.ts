import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { I18nModule } from 'nestjs-i18n';
import { LoggerModule } from 'nestjs-pino';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.service';
import { ScopeModule } from './common/scope/scope.module';
import { AppConfigModule } from './config/config.module';
import { AnalyticsRefreshModule } from './modules/analytics/analytics-refresh.module';
import { ConfigAdminModule } from './modules/config/config-admin.module';
import { OrphanUploadsModule } from './modules/files/orphan-uploads.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportsSchedulerModule } from './modules/reports-scheduler/reports-scheduler.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { WorkerRealtimeModule } from './worker-realtime.module';

/**
 * Standalone worker process (PM2 app `atol-worker`, `node dist/worker.js`): queue consumers and schedulers only, no
 * HTTP. Runs the `messaging`, `webhooks`, `analytics` and `analytics-jobs` queue consumers and registers their job
 * schedulers. Add new queue modules here. The `timers` consumer is NOT here: it stays in the API process (see
 * `TimersService`), because its handlers live in the request-path services.
 */
@Module({
  imports: [
    AppConfigModule,
    ClsModule.forRoot({ global: true }),
    LoggerModule.forRoot({ pinoHttp: { autoLogging: false } }),
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: { path: join(__dirname, 'i18n'), watch: false },
      logging: false,
    }),
    RedisModule,
    PrismaModule,
    ScopeModule,
    WorkerRealtimeModule, // headless Socket.IO emitter so realtime hints reach the API's clients
    NotificationsModule,
    ConfigAdminModule, // global SettingsService (SMS fallback, message limits)
    MessagingModule, // `messaging` queue consumer
    WhatsAppModule, // `webhooks` queue consumer (WebhookProcessor); its controllers are not mounted here
    AnalyticsRefreshModule, // `analytics` queue: materialized-view refresh
    ReportsSchedulerModule, // `analytics-jobs` queue: scheduled reports, nightly scores, trend check
    OrphanUploadsModule, // `files-maintenance` queue: orphan upload cleanup
  ],
})
export class WorkerModule {}
