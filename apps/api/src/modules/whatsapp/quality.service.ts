import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WhatsAppCloudClient } from './core/whatsapp.client';
import { WhatsAppConfig } from './core/whatsapp.config';

const RATINGS = new Set(['GREEN', 'YELLOW', 'RED']);

/** Phone-number quality rating and messaging tier (ATOL-425, doc 05 section 1.7): YELLOW alerts admin; RED also blocks MARKETING sends (provider). */
@Injectable()
export class QualityService {
  private readonly logger = new Logger(QualityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: WhatsAppConfig,
    private readonly client: WhatsAppCloudClient,
    private readonly notifications: NotificationsService,
  ) {}

  private phoneKey(id?: string): string {
    return id ?? this.cfg.phoneNumberId ?? 'default';
  }

  async current() {
    const row = await this.prisma.waPhoneNumber.findUnique({
      where: { phoneNumberId: this.phoneKey() },
    });
    return {
      phoneNumberId: this.phoneKey(),
      displayPhone: row?.displayPhone ?? null,
      qualityRating: row?.qualityRating ?? 'UNKNOWN',
      messagingTier: row?.messagingTier ?? null,
      lastEvent: row?.lastEvent ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  /** `phone_number_quality_update` webhook. */
  async applyEvent(
    phoneNumberId: string | undefined,
    v: { display_phone_number?: string; event?: string; current_limit?: string },
  ): Promise<void> {
    const key = this.phoneKey(phoneNumberId);
    const prev = await this.prisma.waPhoneNumber.findUnique({ where: { phoneNumberId: key } });
    const event = (v.event ?? '').toUpperCase();
    const rating =
      event === 'FLAGGED'
        ? 'YELLOW'
        : event === 'UNFLAGGED'
          ? 'GREEN'
          : (prev?.qualityRating ?? 'UNKNOWN');
    await this.save(
      key,
      {
        displayPhone: v.display_phone_number,
        qualityRating: rating,
        messagingTier: v.current_limit,
        lastEvent: event || undefined,
      },
      prev?.qualityRating,
      event === 'DOWNGRADE' ? `tier ${v.current_limit ?? ''}`.trim() : undefined,
    );
  }

  /** Pulls the real rating from the Graph API (admin "refresh" and the daily health check). */
  async refresh() {
    const r = await this.client.getPhoneNumber();
    const key = this.phoneKey();
    const prev = await this.prisma.waPhoneNumber.findUnique({ where: { phoneNumberId: key } });
    const rating = RATINGS.has(r.quality_rating ?? '') ? (r.quality_rating as string) : 'UNKNOWN';
    await this.save(
      key,
      {
        displayPhone: r.display_phone_number,
        qualityRating: rating,
        messagingTier: r.messaging_limit_tier,
        lastEvent: 'REFRESH',
      },
      prev?.qualityRating,
    );
    return this.current();
  }

  private async save(
    key: string,
    d: { displayPhone?: string; qualityRating: string; messagingTier?: string; lastEvent?: string },
    previous: string | undefined,
    note?: string,
  ): Promise<void> {
    await this.prisma.waPhoneNumber.upsert({
      where: { phoneNumberId: key },
      create: { phoneNumberId: key, ...d },
      update: Object.fromEntries(Object.entries(d).filter(([, val]) => val !== undefined)),
    });
    const worse =
      d.qualityRating !== previous && (d.qualityRating === 'YELLOW' || d.qualityRating === 'RED');
    if (worse || note) {
      this.logger.warn(`WhatsApp number ${key}: quality ${d.qualityRating} ${note ?? ''}`);
      await this.notifications.notify(
        { roles: ['ADMIN'] },
        {
          type: 'wa.quality',
          titleKey: 'notif.wa.quality.title',
          bodyKey: 'notif.wa.quality.body',
          params: { rating: d.qualityRating, tier: d.messagingTier ?? '' },
          severity: d.qualityRating === 'RED' ? 'CRITICAL' : 'WARN',
          dedupeKey: `wa:quality:${d.qualityRating}:${d.messagingTier ?? ''}`,
          deepLink: '/settings/whatsapp',
        },
      );
    }
  }
}
