import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  MessageProvider,
  ProviderError,
  ProviderMessage,
  ProviderResult,
} from '../../messaging/messaging.types';
import { NotificationsService } from '../../notifications/notifications.service';
import { MAX_TEXT_LENGTH, windowState } from '../domain/window';
import {
  buildComponents,
  langCode,
  resolveTemplateCode,
  TemplateVariableError,
} from '../domain/template-render';
import { toWaNumber } from './phone';
import { WhatsAppCloudClient } from './whatsapp.client';
import { WhatsAppConfig } from './whatsapp.config';

const QUALITY_TTL_MS = 30_000;

/**
 * WhatsApp Cloud API provider (ATOL-421), selected by WHATSAPP_ENABLED. Rules enforced here, at the single point
 * every WhatsApp message passes (CLAUDE.md):
 *  - outside the 24 h window only an APPROVED template is sent (anything else is a permanent, logged failure);
 *  - free text (`payload.sessionText`) only inside the window;
 *  - a missing template variable blocks the send and alerts the administrators;
 *  - while the number's quality is RED, MARKETING templates are blocked.
 * Consent / opt-out is checked by the messaging queue before this is called.
 */
@Injectable()
export class WhatsAppProvider implements MessageProvider {
  readonly name = 'whatsapp';
  private readonly logger = new Logger(WhatsAppProvider.name);
  private quality?: { rating: string; at: number };

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: WhatsAppCloudClient,
    private readonly cfg: WhatsAppConfig,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async send(m: ProviderMessage): Promise<ProviderResult> {
    if (!this.cfg.canSend)
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'WhatsApp credentials are not configured',
        false,
      );
    const to = toWaNumber(m.address);
    const sessionText = m.payload['sessionText'];
    if (typeof sessionText === 'string') return this.sendSession(to, sessionText);
    return this.sendTemplate(m, to);
  }

  private async sendSession(to: string, text: string): Promise<ProviderResult> {
    if (!text.trim() || text.length > MAX_TEXT_LENGTH)
      throw new ProviderError(
        'INVALID_TEXT',
        'Text is empty or longer than 4,096 characters',
        false,
      );
    const conv = await this.prisma.waConversation.findFirst({
      where: {
        contactPhone: to,
        ...(this.cfg.phoneNumberId ? { phoneNumberId: this.cfg.phoneNumberId } : {}),
      },
      select: { lastInboundAt: true },
    });
    if (!windowState(conv?.lastInboundAt).open)
      throw new ProviderError(
        'WA_WINDOW_CLOSED',
        'The 24-hour window is closed; send an approved template',
        false,
      );
    const { providerMsgId } = await this.client.sendText(to, text);
    // service conversation: free, so the cost row is known now
    return { providerMsgId, costCategory: 'service', billable: false, costPaise: 0 };
  }

  private async sendTemplate(m: ProviderMessage, to: string): Promise<ProviderResult> {
    if (!m.templateCode)
      throw new ProviderError(
        'NO_TEMPLATE',
        'WhatsApp needs an approved template outside the 24-hour window',
        false,
      );
    const code = resolveTemplateCode(m.templateCode);
    let template = await this.prisma.messageTemplate.findFirst({
      where: { code, language: m.language, isActive: true },
    });
    let languageUsed: string | undefined;
    if ((!template || template.providerStatus !== 'APPROVED') && m.language === 'HI') {
      // M08 US-M08-04: Hindi not approved yet -> approved English, and the fallback is logged
      const en = await this.prisma.messageTemplate.findFirst({
        where: { code, language: 'EN', isActive: true, providerStatus: 'APPROVED' },
      });
      if (en) {
        this.logger.warn(
          `template ${m.templateCode}: Hindi not approved, using English (message ${m.id})`,
        );
        template = en;
        languageUsed = 'EN';
      }
    }
    if (!template || template.providerStatus !== 'APPROVED' || !template.waTemplateName) {
      await this.alertAdmins('template_blocked', m.templateCode, {
        template: m.templateCode,
        status: template?.providerStatus ?? 'MISSING',
      });
      throw new ProviderError(
        'TEMPLATE_NOT_APPROVED',
        `Template ${m.templateCode} (${m.language}) is ${template?.providerStatus ?? 'not defined'}; only APPROVED templates can be sent`,
        false,
      );
    }
    if (template.category === 'MARKETING' && (await this.qualityRating()) === 'RED')
      throw new ProviderError(
        'QUALITY_RED',
        'Marketing messages are paused while the number quality is RED',
        false,
      );

    let components: unknown[];
    try {
      components = buildComponents(template, m.payload);
    } catch (e) {
      if (e instanceof TemplateVariableError) {
        await this.alertAdmins('template_variable_missing', m.templateCode, {
          template: m.templateCode,
          variable: e.variable,
        });
        throw new ProviderError('TEMPLATE_VARIABLE_MISSING', e.message, false);
      }
      throw e;
    }
    const { providerMsgId } = await this.client.sendTemplate({
      to,
      name: template.waTemplateName,
      languageCode: langCode(template.language),
      components,
    });
    return { providerMsgId, languageUsed };
  }

  private async qualityRating(): Promise<string> {
    if (this.quality && Date.now() - this.quality.at < QUALITY_TTL_MS) return this.quality.rating;
    const row = this.cfg.phoneNumberId
      ? await this.prisma.waPhoneNumber.findUnique({
          where: { phoneNumberId: this.cfg.phoneNumberId },
        })
      : null;
    this.quality = { rating: row?.qualityRating ?? 'UNKNOWN', at: Date.now() };
    return this.quality.rating;
  }

  private async alertAdmins(
    kind: string,
    code: string,
    params: Record<string, string>,
  ): Promise<void> {
    try {
      await this.notifications?.notify(
        { roles: ['ADMIN'] },
        {
          type: 'wa.template',
          titleKey: `notif.wa.${kind}.title`,
          bodyKey: `notif.wa.${kind}.body`,
          params,
          severity: 'WARN',
          dedupeKey: `wa:${kind}:${code}`,
          deepLink: '/settings/whatsapp/templates',
        },
      );
    } catch (e) {
      this.logger.warn(`admin alert failed: ${(e as Error).message}`);
    }
  }
}
