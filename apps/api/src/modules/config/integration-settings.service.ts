import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { createPubSubClient } from '../../common/redis/pubsub-client';
import { initSentry, sentryEnabled } from '../../common/monitoring/sentry';
import { parseEnvValue, setOverlay } from '../../config/config-overlay';
import type { Env } from '../../config/env.schema';
import { SecretBox } from '../email/secret-box';
import { EDITABLE_KEYS, findField } from './integrations.service';

/** Redis channel that tells every API and worker process to reload saved integration values. */
export const INTEGRATIONS_CHANNEL = 'atol:integrations:changed';
/** Safety net if a pub/sub message is lost: every process reloads at least this often. */
const RELOAD_EVERY_MS = 60_000;
const MAX_VALUE_LENGTH = 20_000;

/**
 * Loads integration values saved in Administration > Integrations into the config overlay (D-114) and keeps every
 * process in step: a save publishes on Redis and each process reloads; a periodic reload covers lost messages.
 * Values are AES-256-GCM encrypted at rest (SecretBox). Lives in the global config module, so workers load it too.
 */
@Injectable()
export class IntegrationSettingsService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(IntegrationSettingsService.name);
  private sub?: Redis;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly box: SecretBox,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.reload().catch((e: Error) =>
      this.logger.warn(`integration values not loaded: ${e.message}`),
    );
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    this.sub = createPubSubClient(this.redis.client, 'integrations', (m) => this.logger.warn(m));
    this.sub.on('message', () => void this.reload().catch(() => undefined));
    await this.sub.subscribe(INTEGRATIONS_CHANNEL).catch(() => undefined);
    this.timer = setInterval(() => void this.reload().catch(() => undefined), RELOAD_EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
    this.sub?.disconnect();
  }

  /** Reads every saved value and swaps the overlay in one step. A value that fails to decrypt is skipped. */
  async reload(): Promise<void> {
    const rows = await this.prisma.integrationValue.findMany();
    const values: Record<string, string> = {};
    for (const r of rows) {
      if (!EDITABLE_KEYS.has(r.key)) continue;
      try {
        values[r.key] = this.box.decrypt(r.valueEnc);
      } catch {
        this.logger.warn(
          `integration value ${r.key} could not be decrypted; the server value applies`,
        );
      }
    }
    setOverlay(values);
    this.startSentryIfSaved(values);
  }

  /**
   * Sentry normally starts before the app (instrument.ts, from the env file). A DSN saved only in admin starts it here
   * at the first load instead; changing a DSN that is already running needs a restart (shown on the screen).
   */
  private startSentryIfSaved(values: Record<string, string>): void {
    if (
      !values.SENTRY_DSN ||
      sentryEnabled() ||
      this.config.get('NODE_ENV', { infer: true }) === 'test'
    )
      return;
    initSentry({
      SENTRY_DSN: values.SENTRY_DSN,
      SENTRY_TRACES_SAMPLE_RATE:
        values.SENTRY_TRACES_SAMPLE_RATE ??
        String(this.config.get('SENTRY_TRACES_SAMPLE_RATE', { infer: true }) ?? ''),
      APP_ENV: this.config.get('APP_ENV', { infer: true }),
      GIT_SHA: this.config.get('GIT_SHA', { infer: true }),
    });
  }

  /** The saved admin value (decrypted), or null when the key uses the server value. */
  async savedValue(key: string): Promise<string | null> {
    const row = await this.prisma.integrationValue.findUnique({ where: { key } });
    return row ? this.box.decrypt(row.valueEnc) : null;
  }

  /**
   * Saves values of one integration. `null` (or an empty string) removes the saved value, so the server value applies
   * again. Every value is checked with the env schema of its key before anything is written. The audit row names the
   * fields only, never a value.
   */
  async save(
    integration: string,
    values: Record<string, string | null>,
    actorId: string,
    reason?: string,
  ): Promise<void> {
    this.check(integration, values);
    const entries = Object.entries(values);

    const changed: string[] = [];
    const cleared: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const [name, value] of entries) {
        if (value === null || value === '') {
          const r = await tx.integrationValue.deleteMany({ where: { key: name } });
          if (r.count) cleared.push(name);
          continue;
        }
        const valueEnc = this.box.encrypt(value.trim());
        await tx.integrationValue.upsert({
          where: { key: name },
          create: { key: name, valueEnc, createdBy: actorId, updatedBy: actorId },
          update: { valueEnc, updatedBy: actorId },
        });
        changed.push(name);
      }
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'IntegrationSetting',
          actorId,
          reason,
          after: { integration, changed, cleared },
        },
        tx,
      );
    });
    await this.reload();
    await this.redis.client.publish(INTEGRATIONS_CHANNEL, integration).catch(() => undefined);
  }

  /**
   * Checks values of one integration without writing (also used by the change-request kind, D-95): only editable fields
   * of that integration, strings or null, within length, valid for the env schema of the key. Throws VALIDATION_FAILED.
   */
  check(integration: string, values: Record<string, unknown>): void {
    const entries = Object.entries(values);
    if (entries.length === 0)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'values', code: 'NO_CHANGE' }],
      });
    const errors: { field: string; code: string; message?: string }[] = [];
    for (const [name, value] of entries) {
      const hit = findField(integration, name);
      if (!hit || hit.field.file || !EDITABLE_KEYS.has(name)) {
        errors.push({ field: name, code: 'UNKNOWN_FIELD' });
        continue;
      }
      if (value !== null && typeof value !== 'string') {
        errors.push({ field: name, code: 'INVALID_FORMAT' });
        continue;
      }
      if (value === null || value === '') continue;
      if (value.length > MAX_VALUE_LENGTH) {
        errors.push({ field: name, code: 'MAX_LENGTH' });
        continue;
      }
      try {
        parseEnvValue(name, value.trim());
      } catch (e) {
        errors.push({ field: name, code: 'INVALID_FORMAT', message: (e as Error).message });
      }
      if (hit.field.name === 'FIREBASE_SERVICE_ACCOUNT_JSON') {
        try {
          const j = JSON.parse(value) as Record<string, unknown>;
          if (!j.client_email || !j.private_key) throw new Error('not a service account');
        } catch {
          errors.push({ field: name, code: 'PATTERN' });
        }
      }
    }
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });
  }
}
