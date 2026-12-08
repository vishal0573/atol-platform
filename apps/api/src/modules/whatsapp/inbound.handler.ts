import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma, WaMessageType } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { RealtimeService } from '../realtime/realtime.service';
import { WhatsAppConfig } from './core/whatsapp.config';
import { detectConsentKeyword, isDeclineReply } from './domain/keywords';
import { firstResponseDueAt } from './domain/first-response';
import { parseBareRate } from './domain/rate-reply';
import { emitRecipientUpdated } from './recipient-events';
import { waE164 } from './domain/webhook-payload';
import { QUOTE_CHANNEL_SUBMITTER, QuoteChannelSubmitter } from './quote-submitter.port';

interface InboundMessage {
  id: string;
  from: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: { id?: string; caption?: string; mime_type?: string };
  document?: { id?: string; caption?: string; filename?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
  video?: { id?: string; caption?: string; mime_type?: string };
  location?: { latitude?: number; longitude?: number; name?: string; address?: string };
  button?: { text?: string; payload?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
    nfm_reply?: { response_json?: string; body?: string; name?: string };
  };
  reaction?: { message_id?: string; emoji?: string };
  context?: { id?: string };
}

/** Reads a vendor reply that is not a bare rate (ATOL-620); registered by the rate-reading module. */
export interface InboundRateReader {
  (input: {
    waMessageId: string;
    conversationId: string;
    vendorId: string;
    body: string | null;
    receivedAt: Date;
    linkedEnquiryId?: string | null;
    linkedPlacementId?: string | null;
    assignedToId?: string | null;
  }): Promise<void>;
}

interface OpenRequirement {
  kind: 'enquiry' | 'placement';
  id: string;
  ownerId: string;
  branchId: string;
}

const OPEN_PLACEMENT = ['POSTED', 'QUOTES_RECEIVED'] as const;
const OPEN_ENQUIRY = ['POSTED', 'QUOTING'] as const;

const TYPE: Record<string, WaMessageType> = {
  text: 'TEXT',
  image: 'IMAGE',
  document: 'DOCUMENT',
  audio: 'AUDIO',
  voice: 'AUDIO',
  video: 'VIDEO',
  location: 'LOCATION',
  interactive: 'INTERACTIVE',
  button: 'INTERACTIVE',
  reaction: 'REACTION',
};

/**
 * Inbound WhatsApp messages (ATOL-422 / 423): stored in `wa_conversations` + `wa_messages` (idempotent on the provider
 * message id), linked to the vendor by phone, assigned by rule, with opt-out keywords, decline replies and an
 * unambiguous bare-rate reply turned into a quote.
 */
@Injectable()
export class InboundHandler {
  private readonly logger = new Logger(InboundHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly cfg: WhatsAppConfig,
    private readonly calendars: WorkingCalendarService,
    @Optional() @Inject(QUOTE_CHANNEL_SUBMITTER) private readonly quotes?: QuoteChannelSubmitter,
  ) {}

  private rateReader?: InboundRateReader;

  setRateReader(fn: InboundRateReader): void {
    this.rateReader = fn;
  }

  async handle(
    phoneNumberIdRaw: string | undefined,
    m: InboundMessage,
    profileName?: string,
  ): Promise<void> {
    const phoneNumberId = phoneNumberIdRaw ?? this.cfg.phoneNumberId ?? 'default';
    const contactPhone = m.from.replace(/\D/g, '');
    const sentAt = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
    const type = TYPE[m.type ?? ''] ?? (m.interactive?.nfm_reply ? 'FLOW_RESPONSE' : 'TEXT');
    const isFlow = m.interactive?.type === 'nfm_reply' || !!m.interactive?.nfm_reply;
    const wtype: WaMessageType = isFlow ? 'FLOW_RESPONSE' : type;
    const body = this.bodyOf(m);
    const quiet = wtype === 'REACTION' || wtype === 'FLOW_RESPONSE'; // not something staff must answer

    const link = await this.findVendor(contactPhone);
    const open = link ? await this.openRequirements(link.vendorId) : [];
    const first = link ? await this.assignment(link.vendorId, open) : undefined;

    // one transaction: dedupe on the provider message id is the unique index, so a replay rolls back untouched
    let result: {
      conversationId: string;
      waMessageId: string;
      branchId: string | null;
      assignedToId: string | null;
      unread: number;
      created: boolean;
      linkedEnquiryId: string | null;
      linkedPlacementId: string | null;
    };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        let conv = await tx.waConversation.findUnique({
          where: { phoneNumberId_contactPhone: { phoneNumberId, contactPhone } },
        });
        const created = !conv;
        const minutes = await this.settings
          .get('wa.firstResponseMin')
          .catch(() => ({ placement: 15, other: 60 }));
        const forPlacement = open.some((o) => o.kind === 'placement');
        const dueMin = forPlacement ? minutes.placement : minutes.other;
        // D-98: a reply about an open placement is due in clock minutes (placement timers run 24x7); any other
        // reply is due in the branch's working time, so a message at night is not late before the branch opens.
        const dueFor = async (branchId: string | null | undefined): Promise<Date> =>
          firstResponseDueAt(
            sentAt,
            dueMin,
            forPlacement || !branchId
              ? null
              : await this.calendars.forBranch(branchId).catch(() => null),
            forPlacement,
          );
        if (!conv) {
          const newBranchId = first?.branchId ?? link?.onboardingBranchId ?? undefined;
          conv = await tx.waConversation.create({
            data: {
              phoneNumberId,
              contactPhone,
              vendorId: link?.vendorId,
              vendorContactId: link?.contactId,
              assignedToId: first?.assignedToId,
              branchId: newBranchId,
              linkedEnquiryId: first?.linkedEnquiryId,
              linkedPlacementId: first?.linkedPlacementId,
              status: first?.assignedToId ? 'ASSIGNED' : 'NEW',
              firstResponseDueAt: quiet ? undefined : await dueFor(newBranchId),
            },
          });
        }
        const wm = await tx.waMessage.create({
          data: {
            conversationId: conv.id,
            direction: 'IN',
            type: wtype,
            body,
            providerMsgId: m.id,
            replyToProviderMsgId: m.context?.id,
            status: 'DELIVERED',
            timestamp: sentAt,
            meta: this.metaOf(m, profileName),
          },
        });
        const reopen =
          !created && !quiet && (conv.status === 'RESOLVED' || conv.status === 'REPLIED');
        const data: Prisma.WaConversationUpdateInput = {
          lastInboundAt:
            !conv.lastInboundAt || sentAt > conv.lastInboundAt ? sentAt : conv.lastInboundAt,
          lastMessageAt:
            !conv.lastMessageAt || sentAt > conv.lastMessageAt ? sentAt : conv.lastMessageAt,
        };
        if (!quiet) data.unreadCount = { increment: 1 };
        if (reopen) {
          data.status = conv.assignedToId ? 'ASSIGNED' : 'NEW';
          data.firstRespondedAt = null;
          data.firstResponseDueAt = await dueFor(conv.branchId ?? link?.onboardingBranchId);
        }
        // late vendor/branch resolution for conversations started by an unknown number that was added since
        if (!conv.vendorId && link) {
          data.vendor = { connect: { id: link.vendorId } };
          data.vendorContact = { connect: { id: link.contactId } };
          if (!conv.branchId && link.onboardingBranchId)
            data.branch = { connect: { id: link.onboardingBranchId } };
        }
        const upd = await tx.waConversation.update({ where: { id: conv.id }, data });
        return {
          conversationId: conv.id,
          waMessageId: wm.id,
          branchId: upd.branchId,
          assignedToId: upd.assignedToId,
          unread: upd.unreadCount,
          created,
          linkedEnquiryId: upd.linkedEnquiryId,
          linkedPlacementId: upd.linkedPlacementId,
        };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dup = await this.prisma.waMessage.findUnique({
          where: { providerMsgId: m.id },
          select: { id: true },
        });
        if (dup) return; // already stored: idempotent replay
      }
      throw e;
    }

    // ---- side effects (each safe to skip on replay: the message row above is the idempotency gate)
    if (m.type === 'text' || type === 'TEXT') await this.consentKeywords(contactPhone, body);
    await this.replyActions(m, body, link?.vendorId, open, result, wtype, sentAt);

    const room = result.branchId ? `branch:${result.branchId}` : 'mgmt:company';
    this.realtime.emit(room, 'wa.message', {
      conversationId: result.conversationId,
      waMessageId: result.waMessageId,
      direction: 'IN',
      type: wtype,
      unreadCount: result.unread,
      isNew: result.created,
    });
    if (result.assignedToId && !quiet)
      await this.notifyAssignee(result.assignedToId, result.conversationId);
  }

  // ------------------------------------------------------------------ helpers

  private bodyOf(m: InboundMessage): string | null {
    if (m.text?.body) return m.text.body.slice(0, 4096);
    const cap = m.image?.caption ?? m.document?.caption ?? m.video?.caption;
    if (cap) return cap;
    const ir = m.interactive?.button_reply ?? m.interactive?.list_reply;
    if (ir?.title) return ir.title;
    if (m.button?.text) return m.button.text;
    if (m.location) return [m.location.name, m.location.address].filter(Boolean).join(', ') || null;
    if (m.reaction?.emoji) return m.reaction.emoji;
    return null;
  }

  /** Media ids and payloads stay in `meta`; media download is the `download-wa-media` job. */
  private metaOf(m: InboundMessage, profileName?: string): Prisma.InputJsonValue {
    const media = m.image ?? m.document ?? m.audio ?? m.video;
    return {
      ...(profileName ? { profileName } : {}),
      ...(media
        ? {
            media: {
              id: (media as { id?: string }).id,
              mimeType: (media as { mime_type?: string }).mime_type,
            },
          }
        : {}),
      ...(m.location ? { location: { lat: m.location.latitude, lng: m.location.longitude } } : {}),
      ...(m.interactive?.button_reply ? { buttonId: m.interactive.button_reply.id } : {}),
      ...(m.button?.payload ? { buttonId: m.button.payload } : {}),
      ...(m.interactive?.nfm_reply?.response_json
        ? { flowResponse: m.interactive.nfm_reply.response_json }
        : {}),
    } as Prisma.InputJsonValue;
  }

  /** Vendor contact by phone (full E.164 number against mobile / whatsapp); a number shared by two vendors is not auto-linked. */
  private async findVendor(phone: string) {
    const e164 = waE164(phone);
    if (!e164) return undefined;
    const rows = await this.prisma.vendorContact.findMany({
      where: {
        isActive: true,
        OR: [{ mobile: e164 }, { whatsapp: e164 }],
      },
      select: { id: true, vendorId: true, vendor: { select: { onboardingBranchId: true } } },
      take: 3,
    });
    if (new Set(rows.map((r) => r.vendorId)).size !== 1) return undefined;
    const r = rows[0] as (typeof rows)[number];
    return {
      contactId: r.id,
      vendorId: r.vendorId,
      onboardingBranchId: r.vendor.onboardingBranchId,
    };
  }

  /** Requirements the vendor can still quote on (open status, deadline not passed, not declined). */
  async openRequirements(vendorId: string): Promise<OpenRequirement[]> {
    const now = new Date();
    const rows = await this.prisma.requirementRecipient.findMany({
      where: {
        vendorId,
        contactStatus: { not: 'DECLINED' },
        deliveryStatus: { not: 'SUPPRESSED' },
        OR: [
          {
            placement: {
              status: { in: [...OPEN_PLACEMENT] },
              deadlineAt: { gt: now },
              deletedAt: null,
            },
          },
          {
            enquiry: {
              status: { in: [...OPEN_ENQUIRY] },
              deletedAt: null,
              OR: [{ quoteDeadlineAt: null }, { quoteDeadlineAt: { gt: now } }],
            },
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        placement: { select: { id: true, ownerId: true, branchId: true } },
        enquiry: { select: { id: true, ownerId: true, branchId: true } },
      },
    });
    return rows.flatMap((r): OpenRequirement[] =>
      r.placement
        ? [{ kind: 'placement', ...r.placement }]
        : r.enquiry
          ? [{ kind: 'enquiry', ...r.enquiry }]
          : [],
    );
  }

  /** Owner of the vendor's open requirement (M17 US-M17-03), else nobody (branch pool). */
  private async assignment(vendorId: string, open: OpenRequirement[]) {
    const pick = open.length === 1 ? open[0] : open[0];
    if (!pick) return undefined;
    const unique = open.length === 1;
    return {
      assignedToId: pick.ownerId,
      branchId: pick.branchId,
      linkedPlacementId: unique && pick.kind === 'placement' ? pick.id : undefined,
      linkedEnquiryId: unique && pick.kind === 'enquiry' ? pick.id : undefined,
      vendorId,
    };
  }

  private async consentKeywords(contactPhone: string, body: string | null): Promise<void> {
    const keyword = detectConsentKeyword(body);
    if (!keyword) return;
    const e164 = waE164(contactPhone);
    if (!e164) return;
    const contacts = await this.prisma.vendorContact.findMany({
      where: { OR: [{ mobile: e164 }, { whatsapp: e164 }] },
      select: { id: true },
    });
    const now = new Date();
    for (const c of contacts) {
      await this.prisma.audited.vendorContact.update({
        where: { id: c.id },
        data: keyword === 'OPT_OUT' ? { waOptOutAt: now } : { waOptInAt: now },
      });
    }
    this.logger.log(`consent ${keyword} for ${contacts.length} contact(s)`);
  }

  private async replyActions(
    m: InboundMessage,
    body: string | null,
    vendorId: string | undefined,
    open: OpenRequirement[],
    conv: {
      conversationId: string;
      waMessageId: string;
      linkedEnquiryId: string | null;
      linkedPlacementId: string | null;
      assignedToId?: string | null;
    },
    wtype: WaMessageType,
    receivedAt: Date = new Date(),
  ): Promise<void> {
    if (!vendorId || (wtype !== 'TEXT' && wtype !== 'INTERACTIVE')) return;
    const target = this.unambiguous(open, conv);

    // "Not available" quick-reply button: DECLINE:<p|e>:<id>
    const buttonId = m.interactive?.button_reply?.id ?? m.button?.payload;
    const decline = buttonId ? /^DECLINE:([pe]):([0-9a-f-]{36})$/i.exec(buttonId) : null;
    if (decline) {
      await this.decline(
        vendorId,
        decline[1] === 'p' ? 'placement' : 'enquiry',
        decline[2] as string,
      );
      return;
    }
    if (wtype !== 'TEXT') return;
    if (isDeclineReply(body) && target) {
      await this.decline(vendorId, target.kind, target.id);
      return;
    }
    const rate = parseBareRate(body);
    const auto =
      !!rate &&
      !!target &&
      !!this.quotes &&
      (await this.settings.get('wa.autoQuoteFromBareReply').catch(() => false));
    if (!auto) {
      // anything that is not auto-quoted is offered to the rate reader: a DRAFT for a person to confirm (ATOL-620)
      await this.rateReader?.({
        waMessageId: conv.waMessageId,
        conversationId: conv.conversationId,
        vendorId,
        body,
        receivedAt,
        linkedEnquiryId: conv.linkedEnquiryId,
        linkedPlacementId: conv.linkedPlacementId,
        assignedToId: conv.assignedToId,
      }).catch((e) => this.logger.warn(`rate reader: ${String(e)}`));
      return;
    }
    if (!rate || !target || !this.quotes) return;
    try {
      const out = await this.quotes.submitFromChannel({
        vendorId,
        source: 'WHATSAPP_REPLY',
        ratePaise: rate.rupees * 100,
        ...(target.kind === 'placement' ? { placementId: target.id } : { enquiryId: target.id }),
        clientRequestId: `wa:${createHash('sha256').update(m.id).digest('hex').slice(0, 40)}`,
      });
      await this.markExtract(conv.waMessageId, {
        quoteId: out.quote.id,
        created: out.created,
        revised: out.revised,
        ratePaise: rate.rupees * 100,
      });
    } catch (e) {
      // closed / blacklisted / invalid: nothing is created, the reply stays in the inbox for a person
      await this.markExtract(conv.waMessageId, {
        quoteError: e instanceof AppException ? e.code : 'ERROR',
        ratePaise: rate.rupees * 100,
      });
    }
  }

  /** The requirement a reply belongs to: the conversation's linked one, else the only open one; otherwise ambiguous. */
  private unambiguous(
    open: OpenRequirement[],
    conv: { linkedEnquiryId: string | null; linkedPlacementId: string | null },
  ): { kind: 'enquiry' | 'placement'; id: string } | undefined {
    if (conv.linkedPlacementId) return { kind: 'placement', id: conv.linkedPlacementId };
    if (conv.linkedEnquiryId) return { kind: 'enquiry', id: conv.linkedEnquiryId };
    return open.length === 1 ? (open[0] as OpenRequirement) : undefined;
  }

  private async decline(
    vendorId: string,
    kind: 'enquiry' | 'placement',
    id: string,
  ): Promise<void> {
    const row = await this.prisma.requirementRecipient.findFirst({
      where: { vendorId, ...(kind === 'enquiry' ? { enquiryId: id } : { placementId: id }) },
    });
    if (!row || row.contactStatus === 'QUOTED' || row.contactStatus === 'DECLINED') return;
    await this.prisma.requirementRecipient.update({
      where: { id: row.id },
      data: { contactStatus: 'DECLINED', respondedAt: new Date() },
    });
    await emitRecipientUpdated(this.prisma, this.realtime, kind, id, {
      requirementId: id,
      vendorId,
      contactStatus: 'DECLINED',
      deliveryStatus: row.deliveryStatus,
    });
  }

  private async markExtract(waMessageId: string, extract: Record<string, unknown>): Promise<void> {
    await this.prisma.waMessage.update({
      where: { id: waMessageId },
      data: { aiExtract: { ...extract, source: 'bare-rate-rule' } as Prisma.InputJsonValue },
    });
  }

  private async notifyAssignee(employeeId: string, conversationId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { employeeId }, select: { id: true } });
    if (!user) return;
    await this.notifications.notify(
      { userIds: [user.id] },
      {
        type: 'wa.message_assigned',
        titleKey: 'notif.wa.message_assigned.title',
        bodyKey: 'notif.wa.message_assigned.body',
        severity: 'INFO',
        entityType: 'WaConversation',
        entityId: conversationId,
        deepLink: `/whatsapp/${conversationId}`,
        dedupeKey: `wa:msg:${conversationId}`,
      },
    );
  }
}
