import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { overlayVersion } from '../../../config/config-overlay';
import type { Env } from '../../../config/env.schema';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SettingsService } from '../../config/settings.service';
import { msisdn, renderSms, smsParts } from '../domain/sms';
import {
  MessageProvider,
  ProviderError,
  ProviderMessage,
  ProviderResult,
} from '../messaging.types';
import { Msg91Client } from './msg91.client';

/**
 * MSG91 SMS (ATOL-622). Selected by SMS_ENABLED=true; sends only with the credentials and an approved DLT template
 * (the template row must carry the DLT template id). The cost is parts x the configured price per part.
 */
@Injectable()
export class SmsProvider implements MessageProvider {
  readonly name = 'sms';
  private client?: Msg91Client;
  private injected = false;
  /** Overlay version the client was built with: admin-saved credentials (D-114) rebuild it. */
  private builtAt = -1;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Tests replace the HTTP client with a fake. */
  useClient(c: Msg91Client): void {
    this.client = c;
    this.injected = true;
  }

  private get http(): Msg91Client {
    if (this.injected && this.client) return this.client;
    if (this.client && this.builtAt === overlayVersion()) return this.client;
    this.builtAt = overlayVersion();
    this.client = new Msg91Client({
      baseUrl: this.config.get('MSG91_BASE_URL', { infer: true }),
      authKey: this.config.get('MSG91_AUTH_KEY', { infer: true }),
      senderId: this.config.get('MSG91_SENDER_ID', { infer: true }),
      timeoutMs: this.config.get('MSG91_HTTP_TIMEOUT_MS', { infer: true }),
    });
    return this.client;
  }

  /** On, with credentials. The fallback only queues an SMS when this is true. */
  isEnabled(): boolean {
    return this.config.get('SMS_ENABLED', { infer: true }) === true && this.http.configured;
  }

  async send(m: ProviderMessage): Promise<ProviderResult> {
    if (!m.templateCode)
      throw new ProviderError('SMS_TEMPLATE_REQUIRED', 'SMS needs a DLT template', false);
    const tpl = await this.prisma.messageTemplate.findFirst({
      where: { code: m.templateCode, language: m.language, channel: 'SMS', isActive: true },
    });
    if (!tpl?.providerTemplateId || tpl.providerStatus !== 'APPROVED')
      throw new ProviderError(
        'SMS_TEMPLATE_NOT_APPROVED',
        `SMS template ${m.templateCode} has no approved DLT id`,
        false,
      );
    const vars: Record<string, string> = {};
    for (const v of tpl.variables) {
      const x = (m.payload['vars'] as Record<string, unknown> | undefined)?.[v] ?? m.payload[v];
      vars[v] = typeof x === 'string' || typeof x === 'number' ? String(x) : '-';
    }
    const res = await this.http.sendFlow({
      templateId: tpl.providerTemplateId,
      mobile: msisdn(m.address),
      vars,
    });
    const { parts } = smsParts(renderSms(tpl.body, vars));
    const { costPaisePerPart } = await this.settings.get('sms.fallback');
    return {
      providerMsgId: res.requestId || `msg91-${m.id}`,
      costPaise: parts * costPaisePerPart,
      costCategory: 'sms',
      billable: true,
    };
  }
}
