import { Injectable, Logger } from '@nestjs/common';
import { Language, Prisma, TemplateStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { QualityService } from './quality.service';

const TEMPLATE_EVENT: Record<string, TemplateStatus | undefined> = {
  APPROVED: 'APPROVED',
  REINSTATED: 'APPROVED',
  REJECTED: 'REJECTED',
  PENDING: 'PENDING',
  IN_APPEAL: 'PENDING',
  PAUSED: 'PAUSED',
  DISABLED: 'DISABLED',
  PENDING_DELETION: 'DISABLED',
};

const langOf = (code?: string): Language => (code?.toLowerCase().startsWith('hi') ? 'HI' : 'EN');

/** `message_template_status_update`, `phone_number_quality_update`, `account_update` webhooks. */
@Injectable()
export class SystemEventsHandler {
  private readonly logger = new Logger(SystemEventsHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly quality: QualityService,
    private readonly notifications: NotificationsService,
  ) {}

  async template(v: Record<string, unknown>): Promise<void> {
    const event = String(v['event'] ?? '').toUpperCase();
    const status = TEMPLATE_EVENT[event];
    const providerId =
      v['message_template_id'] != null ? String(v['message_template_id']) : undefined;
    const name =
      typeof v['message_template_name'] === 'string' ? v['message_template_name'] : undefined;
    const language = langOf(
      typeof v['message_template_language'] === 'string'
        ? v['message_template_language']
        : undefined,
    );
    const tpl = await this.prisma.messageTemplate.findFirst({
      where: {
        OR: [
          ...(providerId ? [{ providerTemplateId: providerId }] : []),
          ...(name ? [{ waTemplateName: name, language }] : []),
        ],
      },
    });
    if (!tpl) {
      this.logger.warn(`template update for unknown template ${name ?? providerId}`);
      return;
    }
    const reasonRaw = typeof v['reason'] === 'string' ? v['reason'] : undefined;
    const category = (
      typeof v['message_template_category'] === 'string'
        ? v['message_template_category']
        : typeof v['new_category'] === 'string'
          ? v['new_category']
          : undefined
    )?.toUpperCase();
    const data: Prisma.MessageTemplateUpdateInput = {};
    if (status) data.providerStatus = status;
    if (providerId && !tpl.providerTemplateId) data.providerTemplateId = providerId;
    if (status === 'REJECTED')
      data.rejectionReason = (reasonRaw && reasonRaw !== 'NONE' ? reasonRaw : 'REJECTED').slice(
        0,
        300,
      );
    if (status === 'APPROVED') data.rejectionReason = null;
    if (category) data.providerCategory = category.slice(0, 20);
    if (Object.keys(data).length)
      await this.prisma.messageTemplate.update({ where: { id: tpl.id }, data });

    const categoryChanged = !!category && category !== tpl.category;
    if (status === 'REJECTED' || status === 'PAUSED' || status === 'DISABLED' || categoryChanged) {
      await this.notifications.notify(
        { roles: ['ADMIN'] },
        {
          type: 'wa.template',
          titleKey: categoryChanged
            ? 'notif.wa.template_category.title'
            : 'notif.wa.template_status.title',
          bodyKey: categoryChanged
            ? 'notif.wa.template_category.body'
            : 'notif.wa.template_status.body',
          params: {
            code: tpl.code,
            language: tpl.language,
            status: status ?? event,
            category: category ?? tpl.category,
          },
          severity: 'WARN',
          entityType: 'MessageTemplate',
          entityId: tpl.id,
          deepLink: `/settings/whatsapp/templates/${tpl.id}`,
        },
      );
    }
  }

  qualityUpdate(phoneNumberId: string | undefined, v: Record<string, unknown>): Promise<void> {
    return this.quality.applyEvent(phoneNumberId, v as Parameters<QualityService['applyEvent']>[1]);
  }

  async account(field: string, v: Record<string, unknown>): Promise<void> {
    const event = String(v['event'] ?? v['decision'] ?? field);
    const severe = /DISABLED|BAN|RESTRICT|VIOLATION|REJECT/i.test(event);
    await this.notifications.notify(
      { roles: ['ADMIN'] },
      {
        type: 'wa.account',
        titleKey: 'notif.wa.account.title',
        bodyKey: 'notif.wa.account.body',
        params: { event },
        severity: severe ? 'CRITICAL' : 'INFO',
        dedupeKey: `wa:account:${event}`,
        deepLink: '/settings/whatsapp',
      },
    );
  }
}
