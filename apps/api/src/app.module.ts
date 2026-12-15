import { join } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { ClsModule, ClsService } from 'nestjs-cls';
import { AcceptLanguageResolver, I18nModule, I18nService } from 'nestjs-i18n';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { FieldMaskInterceptor } from './common/field-mask/field-mask.interceptor';
import { IdempotencyInterceptor } from './common/idempotency/idempotency.interceptor';
import { ScopeModule } from './common/scope/scope.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AdminApprovalGuard } from './common/guards/admin-approval.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule, RedisService } from './common/redis/redis.service';
import { ensureRequestId } from './common/request-id';
import { AppConfigModule } from './config/config.module';
import type { Env } from './config/env.schema';
import { throttleLimits } from './config/throttle-limits';
import { MetricsModule } from './metrics/metrics.module';
import { HealthModule } from './health/health.module';
import { AccessAdminModule } from './modules/access/access-admin.module';
import { AdminQueuesModule } from './modules/admin-queues/admin-queues.module';
import { AuthModule } from './modules/auth/auth.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { BlacklistModule } from './modules/blacklist/blacklist.module';
import { EscalationModule } from './modules/escalation/escalation.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { AuditQueryModule } from './modules/audit/audit-query.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { DashboardsModule } from './modules/dashboards/dashboards.module';
import { RegistersModule } from './modules/registers/registers.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ScorecardsModule } from './modules/scorecards/scorecards.module';
import { RateAnalysisModule } from './modules/rate-analysis/rate-analysis.module';
import { DrilldownModule } from './modules/drilldown/drilldown.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { OrphanUploadsModule } from './modules/files/orphan-uploads.module';
import { ReportsSchedulerModule } from './modules/reports-scheduler/reports-scheduler.module';
import { VendorFinderModule } from './modules/vendor-finder/vendor-finder.module';
import { ImportsModule } from './modules/imports/imports.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { MastersModule } from './modules/masters/masters.module';
import { OrgModule } from './modules/org/org.module';
import { EnquiriesModule } from './modules/enquiries/enquiries.module';
import { PlacementsModule } from './modules/placements/placements.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { RatesModule } from './modules/rates/rates.module';
import { RequirementsModule } from './modules/requirements/requirements.module';
import { SupplyModule } from './modules/supply/supply.module';
import { AppVersionMiddleware } from './modules/config/app-version.middleware';
import { ConfigAdminModule } from './modules/config/config-admin.module';
import { IntegrationsAdminModule } from './modules/config/integrations-admin.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { AccountDeletionModule } from './modules/account-deletion/account-deletion.module';
import { AiModule } from './modules/ai/ai.module';
import { EmailModule } from './modules/email/email.module';
import { LegacyModule } from './modules/legacy/legacy.module';

const headerValue = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

import { DocumentsModule } from './modules/documents/documents.module';

import { FollowupsModule } from './modules/followups/followups.module';

import { AnnouncementsModule } from './modules/announcements/announcements.module';

import { HelpModule } from './modules/help/help.module';

import { QuoteLinksModule } from './modules/quote-links/quote-links.module';

import { MapsModule } from './modules/maps/maps.module';

import { RateReadingModule } from './modules/rate-reading/rate-reading.module';

import { AiExtrasModule } from './modules/ai-extras/ai-extras.module';

@Module({
  imports: [
    AppConfigModule,
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: true,
        generateId: true,
        idGenerator: (req: IncomingMessage) => ensureRequestId(req),
        setup: (cls, req, res) => {
          cls.set('ip', (req as { ip?: string }).ip);
          cls.set('device', headerValue(req.headers['x-device-id']));
          cls.set('reason', headerValue(req.headers['x-action-reason']));
          res.setHeader('X-Request-Id', cls.getId());
        },
      },
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const isDev = config.get('NODE_ENV', { infer: true }) === 'development';
        return {
          pinoHttp: {
            level: config.get('LOG_LEVEL', { infer: true }),
            genReqId: (req: IncomingMessage) => ensureRequestId(req),
            transport: isDev
              ? { target: 'pino-pretty', options: { singleLine: true, colorize: true } }
              : undefined,
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'res.headers["set-cookie"]',
                '*.password',
                '*.*.password',
                '*.token',
                '*.*.token',
                '*.secret',
                '*.*.secret',
                '*.currentPassword',
                '*.*.currentPassword',
                '*.otp',
                '*.code',
                '*.refreshToken',
                '*.accessToken',
                // integration values saved from the admin screen (D-114)
                '*.values',
                '*.*.values',
              ],
              censor: '[redacted]',
            },
            autoLogging: { ignore: (req: IncomingMessage) => (req.url ?? '').endsWith('/health') },
            customProps: (req: IncomingMessage & { id?: unknown }) => ({ requestId: req.id }),
            serializers: {
              req: (req: { id: string; method: string; url: string }) => ({
                id: req.id,
                method: req.method,
                url: req.url,
              }),
              res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
            },
          },
        };
      },
    }),
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: { path: join(__dirname, 'i18n'), watch: false },
      resolvers: [AcceptLanguageResolver],
      logging: false,
    }),
    RedisModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisService],
      useFactory: (config: ConfigService<Env, true>, redis: RedisService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: 60_000,
            limit: config.get('THROTTLE_DEFAULT_PER_MIN', { infer: true }),
          },
        ],
        // Redis-backed (doc 03); tests use the in-memory default so runs do not share counters.
        storage:
          config.get('NODE_ENV', { infer: true }) === 'test'
            ? undefined
            : new ThrottlerStorageRedisService(redis.cache),
      }),
    }),
    PrismaModule,
    HealthModule,
    MetricsModule,
    AuthModule,
    ScopeModule,
    ConfigAdminModule,
    IntegrationsAdminModule,
    SessionsModule,
    AccountDeletionModule,
    RealtimeModule,
    AccessAdminModule,
    OrgModule,
    MastersModule,
    ImportsModule,
    SupplyModule,
    MessagingModule,
    NotificationsModule,
    WhatsAppModule,
    RequirementsModule,
    EnquiriesModule,
    PlacementsModule,
    RatesModule,
    QuotesModule,
    EscalationModule,
    TasksModule,
    EmailModule,
    LegacyModule,
    AiModule,
    BlacklistModule,
    ApprovalsModule,
    AdminQueuesModule,
    AuditQueryModule,
    AnalyticsModule,
    DashboardsModule,
    RegistersModule,
    ReportsModule,
    VendorFinderModule,
    AiExtrasModule,
    RateReadingModule,
    MapsModule,
    QuoteLinksModule,
    HelpModule,
    AnnouncementsModule,
    FollowupsModule,
    DocumentsModule,
    ScorecardsModule,
    RateAnalysisModule,
    DrilldownModule,
    FeedbackModule,
    ReportsSchedulerModule,
    OrphanUploadsModule,
  ],
  providers: [
    // Order matters: throttle -> authenticate -> authorise (doc 09 section 4).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: AdminApprovalGuard }, // D-97, after the permission check
    // Outermost first: idempotency stores the already-masked response; field masking runs inside it.
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_INTERCEPTOR, useClass: FieldMaskInterceptor },
    {
      provide: APP_FILTER,
      inject: [I18nService, ClsService],
      useFactory: (i18n: I18nService, cls: ClsService) =>
        new AllExceptionsFilter(i18n as never, () => (cls.isActive() ? cls.getId() : undefined)),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(AppVersionMiddleware).forRoutes('*');
  }

  constructor(config: ConfigService<Env, true>) {
    throttleLimits.login = config.get('THROTTLE_LOGIN_PER_MIN', { infer: true });
    throttleLimits.otpRequest = config.get('THROTTLE_OTP_PER_10MIN', { infer: true });
  }
}
