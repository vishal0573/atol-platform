import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema';

/** WhatsApp Cloud API settings read from env (ATOL-owned Meta account; secrets never stored in git). */
@Injectable()
export class WhatsAppConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  private get<K extends keyof Env>(k: K): Env[K] {
    return this.config.get(k, { infer: true }) as Env[K];
  }

  get enabled(): boolean {
    return this.get('WHATSAPP_ENABLED');
  }
  get baseUrl(): string {
    return `${this.get('WHATSAPP_API_BASE_URL').replace(/\/+$/, '')}/${this.get('WHATSAPP_GRAPH_VERSION')}`;
  }
  get timeoutMs(): number {
    return this.get('WHATSAPP_HTTP_TIMEOUT_MS');
  }
  get wabaId(): string | undefined {
    return this.get('WHATSAPP_WABA_ID');
  }
  get phoneNumberId(): string | undefined {
    return this.get('WHATSAPP_PHONE_NUMBER_ID');
  }
  get accessToken(): string | undefined {
    return this.get('WHATSAPP_ACCESS_TOKEN');
  }
  get appSecret(): string | undefined {
    return this.get('WHATSAPP_APP_SECRET');
  }
  get verifyToken(): string | undefined {
    return this.get('WHATSAPP_VERIFY_TOKEN');
  }
  get flowKeyPassphrase(): string | undefined {
    return this.get('WHATSAPP_FLOW_PRIVATE_KEY_PASSPHRASE');
  }

  /** PEM of the Flow endpoint private key: the key file when set and readable, else the inline env value. */
  flowPrivateKey(): string | undefined {
    const path = this.get('WHATSAPP_FLOW_PRIVATE_KEY_PATH');
    if (path) {
      try {
        return readFileSync(path, 'utf8');
      } catch {
        /* fall through to the inline value */
      }
    }
    const inline = this.get('WHATSAPP_FLOW_PRIVATE_KEY');
    return inline ? inline.replace(/\\n/g, '\n') : undefined;
  }

  /** Credentials needed to call the Graph API. */
  get canSend(): boolean {
    return !!(this.phoneNumberId && this.accessToken);
  }
}
