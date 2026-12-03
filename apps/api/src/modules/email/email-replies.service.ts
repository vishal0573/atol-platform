import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { aiException } from '../ai/ai-errors';
import { EnquiryPrefillService } from '../ai/enquiry-prefill.service';
import { DRAFT_SCHEMA, DRAFT_SYSTEM, draftIsSafe } from '../ai/features/draft-reply';
import { SettingsService } from '../config/settings.service';
import { CreateEnquiryDto } from '../enquiries/dto/enquiries.dto';
import { EnquiriesService } from '../enquiries/enquiries.service';
import { fieldError } from '../requirements/guards';
import { cleanHtml, findPlaceholders, textToHtml } from './domain/attachments';
import { DraftRequestDto, ManualDraftDto, UpdateDraftDto } from './dto/email.dto';
import { EmailAccess } from './email-access.service';
import { EmailSlaService } from './email-sla.service';
import { MailProviderError, OutgoingMail } from './providers/mail-provider';
import { MailProviders } from './providers/mail-providers';

const rePrefix = (s: string) => (/^re:/i.test(s) ? s : `Re: ${s}`).slice(0, 300);

/**
 * Replies (M18 US-M18-08, 09; M19 US-M19-04): AI or manual drafts, explicit send by a permitted user, extraction of a
 * draft enquiry. A draft is never sent by the system; `send` is the only path that reaches the provider.
 */
@Injectable()
export class EmailRepliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EmailAccess,
    private readonly ai: AiService,
    private readonly prefill: EnquiryPrefillService,
    private readonly providers: MailProviders,
    private readonly sla: EmailSlaService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly enquiries: EnquiriesService,
  ) {}

  private async newDraft(
    user: AuthUser,
    t: { id: string; accountId: string; subject: string; senderAddr: string | null },
    data: Partial<Prisma.EmailMessageUncheckedCreateInput> & { bodyText: string },
  ) {
    const account = await this.prisma.emailAccount.findUniqueOrThrow({
      where: { id: t.accountId },
    });
    const id = randomUUID();
    return this.prisma.emailMessage.create({
      data: {
        threadId: t.id,
        accountId: t.accountId,
        providerMsgId: `draft:${id}`,
        messageIdHeader: `<draft-${id}@draft.local>`,
        references: [],
        direction: 'OUT',
        fromAddr: account.address,
        toAddrs: t.senderAddr ? [t.senderAddr] : [],
        ccAddrs: [],
        bccAddrs: [],
        subject: rePrefix(t.subject),
        isDraft: true,
        sentById: user.employeeId,
        occurredAt: new Date(),
        createdBy: user.id,
        ...data,
      },
    });
  }

  /** AI draft (US-M19-04). Needs mailbox consent; the reply is a suggestion saved as a draft, never sent. */
  async aiDraft(id: string, dto: DraftRequestDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (!(await this.access.canSend(user, t.account))) throw new AppException('FORBIDDEN');
    const msgs = await this.prisma.emailMessage.findMany({
      where: { threadId: id, isDraft: false },
      orderBy: { occurredAt: 'desc' },
      take: 5,
    });
    const lastIn = msgs.find((m) => m.direction === 'IN');
    if (!lastIn) throw new AppException('INVALID_STATE_TRANSITION');
    const me = user.employeeId
      ? await this.prisma.employee.findUnique({
          where: { id: user.employeeId },
          select: { name: true },
        })
      : null;
    const client = t.clientId
      ? await this.prisma.client.findUnique({ where: { id: t.clientId }, select: { name: true } })
      : null;
    const lang = dto.language ?? user.language;
    const content = [
      `sender_name: ${me?.name ?? 'ATOL team'}`,
      `language: ${lang}`,
      `tone: ${dto.tone ?? 'formal'}`,
      client ? `client: ${client.name}` : '',
      dto.intent ? `user_guidance: ${dto.intent}` : '',
      'thread (newest first):',
      ...msgs.map(
        (m) => `[${m.direction === 'IN' ? 'received' : 'sent'}]\n${m.bodyText.slice(0, 2000)}`,
      ),
    ]
      .filter(Boolean)
      .join('\n');
    const names = [t.senderName ?? '', me?.name ?? ''].filter(Boolean);
    const res = await this.ai.run({
      feature: 'email.draft',
      system: DRAFT_SYSTEM,
      content,
      schema: DRAFT_SCHEMA,
      maxTokens: 700,
      temperature: 0.4,
      source: 'email',
      sourceConsent: t.account.aiConsent,
      userId: user.id,
      entity: { type: 'EmailThread', id },
      mask: { names },
      validate: (d, masker) => draftIsSafe(d, masker.tokens(), content),
    });
    if (!res.ok) throw aiException(res.reason);
    const body = res.unmask(res.data.body);
    const draft = await this.newDraft(user, t, {
      bodyText: body,
      aiDraftBody: body,
      aiRequestId: res.requestId,
      subject: res.data.subject ? res.unmask(res.data.subject).slice(0, 300) : rePrefix(t.subject),
      inReplyTo: lastIn.messageIdHeader,
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'EmailMessage',
      entityId: draft.id,
      after: { threadId: id, action: 'ai_draft', requestId: res.requestId },
    });
    return {
      message: draft,
      assumptions: res.data.assumptions.map((a) => res.unmask(a)),
      questionsForUser: (res.data.questions_for_user ?? []).map((a) => res.unmask(a)),
      placeholders: findPlaceholders(body),
    };
  }

  async manualDraft(id: string, dto: ManualDraftDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (!(await this.access.canSend(user, t.account))) throw new AppException('FORBIDDEN');
    const last = await this.prisma.emailMessage.findFirst({
      where: { threadId: id, direction: 'IN', isDraft: false },
      orderBy: { occurredAt: 'desc' },
      select: { messageIdHeader: true },
    });
    const draft = await this.newDraft(user, t, {
      bodyText: dto.body,
      subject: dto.subject ? dto.subject.slice(0, 300) : rePrefix(t.subject),
      ...(dto.to ? { toAddrs: dto.to } : {}),
      ...(dto.cc ? { ccAddrs: dto.cc } : {}),
      inReplyTo: last?.messageIdHeader ?? null,
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'EmailMessage',
      entityId: draft.id,
      after: { threadId: id, action: 'draft' },
    });
    return draft;
  }

  private async loadDraft(messageId: string, user: AuthUser) {
    const m = await this.prisma.emailMessage.findUnique({ where: { id: messageId } });
    if (!m) throw new AppException('NOT_FOUND');
    const t = await this.access.requireThread(user, m.threadId);
    if (m.direction !== 'OUT') throw new AppException('INVALID_STATE_TRANSITION');
    if (!m.isDraft) throw new AppException('DRAFT_ALREADY_SENT');
    // drafts are personal until sent
    if (m.createdBy && m.createdBy !== user.id && !user.permissions.has('email.connect'))
      throw new AppException('NOT_FOUND');
    return { m, t };
  }

  async updateDraft(messageId: string, dto: UpdateDraftDto, user: AuthUser) {
    const { m } = await this.loadDraft(messageId, user);
    const updated = await this.prisma.emailMessage.update({
      where: { id: m.id },
      data: {
        ...(dto.subject !== undefined ? { subject: dto.subject.slice(0, 300) } : {}),
        ...(dto.body !== undefined ? { bodyText: dto.body } : {}),
        ...(dto.to ? { toAddrs: dto.to } : {}),
        ...(dto.cc ? { ccAddrs: dto.cc } : {}),
      },
    });
    return updated;
  }

  async discardDraft(messageId: string, user: AuthUser) {
    const { m } = await this.loadDraft(messageId, user);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailMessage.delete({ where: { id: m.id } });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'EmailMessage',
          entityId: m.id,
          before: { isDraft: true },
          after: { action: 'discard_draft', threadId: m.threadId },
        },
        tx,
      );
    });
    await this.ai.markOutcome(m.aiRequestId, 'REJECTED');
    return { id: m.id, discarded: true };
  }

  /** The only path that sends: checks permission, mailbox state, placeholders and size, then the provider (SMTP fallback). */
  async send(messageId: string, user: AuthUser) {
    const { m, t } = await this.loadDraft(messageId, user);
    if (!(await this.access.canSend(user, t.account))) throw new AppException('FORBIDDEN');
    const account = t.account;
    if (account.status !== 'CONNECTED' || !account.isActive)
      throw new AppException('MAILBOX_NOT_CONNECTED');
    if (!m.toAddrs.length) throw fieldError('to', 'REQUIRED');
    if (!m.bodyText.trim()) throw fieldError('body', 'REQUIRED');
    const open = findPlaceholders(m.bodyText);
    if (open.length) throw fieldError('body', 'PLACEHOLDER_UNFILLED', { placeholders: open });
    const limits = await this.settings.get('email.attachments');
    const size = Buffer.byteLength(m.bodyText, 'utf8');
    if (size > limits.maxSendMb * 1024 * 1024) throw fieldError('body', 'TOO_LARGE');

    const last = await this.prisma.emailMessage.findFirst({
      where: { threadId: t.id, direction: 'IN', isDraft: false },
      orderBy: { occurredAt: 'desc' },
      select: { messageIdHeader: true, references: true },
    });
    const mail: OutgoingMail = {
      from: account.address,
      to: m.toAddrs,
      cc: m.ccAddrs,
      subject: m.subject,
      text: m.bodyText,
      html: cleanHtml(textToHtml(m.bodyText)),
      ...(last ? { inReplyTo: last.messageIdHeader } : {}),
      references: last ? [...last.references, last.messageIdHeader] : [],
      attachments: [],
    };

    let sent;
    try {
      sent = await this.providers.forAccount(account).send(account, mail);
    } catch (e) {
      const fallback = this.providers.smtpFallback(account);
      if (!fallback || (e instanceof MailProviderError && e.code === 'REJECTED')) {
        await this.failSend(m.id, e);
        throw e instanceof AppException ? e : new AppException('PROVIDER_UNAVAILABLE');
      }
      try {
        sent = await fallback.send(account, mail);
      } catch (e2) {
        await this.failSend(m.id, e2);
        throw new AppException('PROVIDER_UNAVAILABLE');
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.emailMessage.update({
        where: { id: m.id },
        data: {
          isDraft: false,
          providerMsgId: sent.providerMsgId,
          messageIdHeader: sent.messageId,
          deliveryStatus: 'SENT',
          sendError: null,
          sentAt: now,
          occurredAt: now,
          sentById: user.employeeId ?? m.sentById,
          references: mail.references,
        },
      });
      await tx.emailThread.update({
        where: { id: t.id },
        data: {
          status: 'REPLIED',
          overdue: false,
          lastMessageAt: now,
          messageCount: { increment: 1 },
          firstRespondedAt: t.firstRespondedAt ?? now,
        },
      });
      await tx.emailThreadEvent.create({
        data: { threadId: t.id, type: 'REPLIED', actorId: user.id, data: { messageId: m.id } },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'EmailMessage',
          entityId: m.id,
          after: { action: 'send', threadId: t.id, to: m.toAddrs, subject: m.subject },
        },
        tx,
      );
    });
    await this.sla.stop(t.id, 'COMPLETED', user.id, 'REPLIED');
    if (m.aiRequestId)
      await this.ai.markOutcome(
        m.aiRequestId,
        m.aiDraftBody && m.aiDraftBody === m.bodyText ? 'ACCEPTED' : 'EDITED',
      );
    return this.prisma.emailMessage.findUniqueOrThrow({ where: { id: m.id } });
  }

  private async failSend(messageId: string, e: unknown): Promise<void> {
    await this.prisma.emailMessage
      .update({
        where: { id: messageId },
        data: {
          deliveryStatus: 'FAILED',
          sendError: String((e as Error).message ?? e).slice(0, 300),
        },
      })
      .catch(() => undefined);
  }

  // ------------------------------------------------------------------ enquiry from email (US-M18-04)

  /** Extraction for review: nothing is created here; the suggestion is kept on the thread for the form. */
  async extract(id: string, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    const first = await this.prisma.emailMessage.findFirst({
      where: { threadId: id, direction: 'IN', isDraft: false },
      orderBy: { occurredAt: 'asc' },
      include: { emailAttachments: { select: { fileName: true } } },
    });
    if (!first) throw new AppException('INVALID_STATE_TRANSITION');
    const res = await this.prefill.build(
      {
        source: 'email',
        subject: t.subject,
        body: first.bodyText.slice(0, 10_000),
        attachmentNames: first.emailAttachments.map((a) => a.fileName),
      },
      {
        userId: user.id,
        source: 'email',
        sourceConsent: t.account.aiConsent,
        entity: { type: 'EmailThread', id },
      },
    );
    if (!res.ok) throw aiException(res.reason);
    await this.prisma.emailThread.update({
      where: { id },
      data: { aiExtract: res.prefill as unknown as Prisma.InputJsonValue },
    });
    return { requestId: res.requestId, prefill: res.prefill, clientId: t.clientId };
  }

  /** The reviewed form is posted here: the enquiry is created through the enquiries service and linked to the thread. */
  async createEnquiry(
    id: string,
    dto: CreateEnquiryDto,
    user: AuthUser,
    extractRequestId?: string,
  ) {
    const t = await this.access.requireThread(user, id);
    dto.sourceEmailThreadId = id;
    const enquiry = await this.enquiries.create(dto, user);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: { enquiryId: enquiry.id, clientId: t.clientId ?? dto.clientId },
      });
      await tx.emailThreadEvent.create({
        data: {
          threadId: id,
          type: 'ENQUIRY_CREATED',
          actorId: user.id,
          data: { enquiryId: enquiry.id },
        },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          after: { enquiryId: enquiry.id, action: 'create_enquiry' },
        },
        tx,
      );
    });
    if (extractRequestId) await this.ai.markOutcome(extractRequestId, 'ACCEPTED');
    return enquiry;
  }
}
