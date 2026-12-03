import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';

export type LegacyMode = 'off' | 'api' | 'file';

/** Env-driven switches of the legacy integration (everything is off unless LEGACY_MODE says otherwise). */
@Injectable()
export class LegacyConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get mode(): LegacyMode {
    return this.config.get('LEGACY_MODE', { infer: true });
  }
  get enabled(): boolean {
    return this.mode !== 'off';
  }
  get apiKeyHash(): string | undefined {
    return this.config.get('LEGACY_API_KEY_HASH', { infer: true })?.trim().toLowerCase();
  }
  get allowedIps(): string[] {
    return (this.config.get('LEGACY_ALLOWED_IPS', { infer: true }) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  get baseUrl(): string | undefined {
    return this.config.get('LEGACY_BASE_URL', { infer: true })?.replace(/\/+$/, '');
  }
  get outboundKey(): string | undefined {
    return this.config.get('LEGACY_OUTBOUND_KEY', { infer: true });
  }
  get exchangeDir(): string {
    return this.config.get('LEGACY_EXCHANGE_DIR', { infer: true });
  }
  get httpTimeoutMs(): number {
    return this.config.get('LEGACY_HTTP_TIMEOUT_MS', { infer: true });
  }
  get ratePerMin(): number {
    return this.config.get('LEGACY_RATE_LIMIT_PER_MIN', { infer: true });
  }
  get hmacKey(): string {
    return this.config.get('TOKEN_HMAC_KEY', { infer: true });
  }
  /** True when the platform can reach the legacy system by API. */
  get apiReady(): boolean {
    return this.mode === 'api' && !!this.baseUrl && !!this.outboundKey;
  }
}
