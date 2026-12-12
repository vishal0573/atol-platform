import type { IncomingMessage } from 'node:http';
import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import helmet from 'helmet';
import { RedisIoAdapter } from './modules/realtime/redis-io.adapter';
import { createValidationPipe } from './common/pipes/validation.pipe';
import type { Env } from './config/env.schema';

export const API_PREFIX = 'api/v1';

/** Settings shared by main.ts and the e2e tests so tests exercise the real pipeline. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const production = config.get('NODE_ENV', { infer: true }) === 'production';

  (app.getHttpAdapter().getInstance() as Express).set(
    'trust proxy',
    config.get('TRUST_PROXY', { infer: true }),
  );
  // /metrics stays at the root: Prometheus scrapes it from localhost and it is bearer-token gated (metrics.controller.ts)
  app.setGlobalPrefix(API_PREFIX, { exclude: ['metrics'] });
  // Webhook signatures are computed over the exact bytes Meta sent: keep the raw body for /webhooks/* only
  // (replaces Nest's default JSON parser; every other route is parsed exactly as before).
  // Webhook payloads (WhatsApp media metadata, batches) get 5mb; everything else 256kb (forms and JSON never come close; files are multipart). Both parsers are registered
  // explicitly, so Nest does not add its default 100kb one.
  const isWebhook = (req: IncomingMessage) => (req.url ?? '').includes('/webhooks/');
  const nest = app as NestExpressApplication;
  nest.useBodyParser('json', {
    limit: '256kb',
    type: (req: IncomingMessage) =>
      !isWebhook(req) && /json/i.test(String(req.headers['content-type'] ?? '')),
  });
  nest.useBodyParser('json', {
    limit: '5mb',
    type: isWebhook,
    verify: (req: IncomingMessage & { rawBody?: Buffer }, _res: unknown, buf: Buffer) => {
      req.rawBody = buf;
    },
  });
  nest.useBodyParser('urlencoded', { limit: '256kb', extended: true });
  app.use(helmet({ contentSecurityPolicy: production ? undefined : false }));
  app.use(compression());
  app.use(cookieParser());
  app.enableCors({
    origin: config
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept-Language',
      'X-Request-Id',
      'X-Device-Id',
      'X-App-Version',
      'X-App-Flavor',
      'X-Client',
      'X-Action-Reason',
      'Idempotency-Key',
      'If-Match',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'X-Min-App-Version', 'Idempotent-Replay'],
  });
  app.useGlobalPipes(createValidationPipe());
  app.useWebSocketAdapter(new RedisIoAdapter(app));
  app.enableShutdownHooks();
}

export function buildOpenApi(app: INestApplication) {
  const options = new DocumentBuilder()
    .setTitle('ATOL Transport Operations Platform API')
    .setDescription('Errors are RFC 7807 problem+json. See docs/architecture/03-api-spec.md.')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, options);
}

/** Swagger UI at /api/docs, JSON at /api/docs-json. Never in production. */
export function setupSwagger(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  if (config.get('NODE_ENV', { infer: true }) === 'production') return;
  SwaggerModule.setup('api/docs', app, buildOpenApi(app), { jsonDocumentUrl: 'api/docs-json' });
}
