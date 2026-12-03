import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Language, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule } from '../../common/scope/scope.rules';
import { ScopeService } from '../../common/scope/scope.service';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import { bodyVariables, lookupVariable, renderBody } from './domain/template-render';
import { last10 } from './domain/webhook-payload';
import { decideReply, MAX_TEXT_LENGTH, windowState } from './domain/window';
import type { AssignDto, ConversationListQueryDto, LinkDto, ReplyDto } from './dto/wa.dto';

// Inbox rows follow the branch they were assigned to; "own" scopes see what is assigned to them.
registerScopeRule('WaConversation', { branch: 'branchId', owner: 'assignedToId' });

const rank = { QUEUED: 0, SUPPRESSED: 0, SENT: 1, FAILED: 1, DELIVERED: 2, READ: 3 } as const;

const CONV_INCLUDE = {
  vendor: { select: { id: true, firm: true, type: true, language: true } },
  vendorContact: { select: { id: true, name: true } },
  assignedTo: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  linkedEnquiry: { select: { id: true, number: true } },
  linkedPlacement: { select: { id: true, number: true } },
} satisfies Prisma.WaConversationInclude;

type ConvRow = Prisma.WaConversationGetPayload<{ include: typeof CONV_INCLUDE }>;

/** Shared WhatsApp inbox (M17, ATOL-424): scoped by branch, assignment, reply rules, linking, unread counts. */
@Injectable()
export class InboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly messaging: MessagingService,
    private readonly realtime: RealtimeService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------------ views

  private present(
    c: ConvRow,
    now = new Date(),
    last?: { body: string | null; type: string; direction: string },
  ) {
    const w = windowState(c.lastInboundAt, now);
    const waiting = (c.status === 'NEW' || c.status === 'ASSIGNED') && !c.firstRespondedAt;
    return {
      id: c.id,
      contactPhone: c.contactPhone,
      status: c.status,
      unreadCount: c.unreadCount,
      lastInboundAt: c.lastInboundAt,
      lastOutboundAt: c.lastOutboundAt,
      lastMessageAt: c.lastMessageAt,
      windowOpen: w.open,
      windowExpiresAt: w.expiresAt,
      windowRemainingSec: Math.floor(w.remainingMs / 1000),
      firstResponseDueAt: c.firstResponseDueAt,
      firstRespondedAt: c.firstRespondedAt,
      replyOverdue:
        waiting && !!c.firstResponseDueAt && c.firstResponseDueAt.getTime() < now.getTime(),
      vendor: c.vendor,
      vendorContact: c.vendorContact,
      unknownContact: !c.vendorId,
      assignedTo: c.assignedTo,
      branch: c.branch,
      linkedEnquiry: c.linkedEnquiry,
      linkedPlacement: c.linkedPlacement,
      lastMessage: last ? { body: last.body, type: last.type, direction: last.direction } : null,
      createdAt: c.createdAt,
    };
  }

  private async load(user: AuthUser, id: string): Promise<ConvRow> {
    return this.scope.requireVisible(
      user,
      'WaConversation',
      (where) => this.prisma.waConversation.findFirst({ where, include: CONV_INCLUDE }),
      { id },
    );
  }

  async list(user: AuthUser, q: ConversationListQueryDto) {
    const and: Prisma.WaConversationWhereInput[] = [];
    if (q.status) and.push({ status: q.status });
    if (q.assignedTo === 'me')
      and.push({ assignedToId: user.employeeId ?? '00000000-0000-0000-0000-000000000000' });
    if (q.branchId) and.push({ branchId: q.branchId });
    if (q.unread) and.push({ unreadCount: { gt: 0 } });
    if (q.q?.trim()) {
      const term = q.q.trim();
      const digits = term.replace(/\D/g, '');
      and.push({
        OR: [
          ...(digits.length >= 3 ? [{ contactPhone: { contains: digits } }] : []),
          { vendor: { firm: { contains: term, mode: 'insensitive' as const } } },
          { vendorContact: { name: { contains: term, mode: 'insensitive' as const } } },
        ],
      });
    }
    const cur = decodeCursor<{ t: string | null; id: string }>(q.cursor);
    if (cur?.id) {
      and.push(
        cur.t
          ? {
              OR: [
                { lastMessageAt: { lt: new Date(cur.t) } },
                { lastMessageAt: new Date(cur.t), id: { lt: cur.id } },
                { lastMessageAt: null },
              ],
            }
          : { lastMessageAt: null, id: { lt: cur.id } },
      );
    }
    const where = await this.scope.scoped<Prisma.WaConversationWhereInput>(
      user,
      'WaConversation',
      and.length ? { AND: and } : {},
    );
    const rows = await this.prisma.waConversation.findMany({
      where,
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
      take: q.limit + 1,
      include: CONV_INCLUDE,
    });
    const page = toCursorPage(rows, q.limit, (r) => ({
      t: r.lastMessageAt?.toISOString() ?? null,
      id: r.id,
    }));
    const lastMsgs = await this.prisma.waMessage.findMany({
      where: { conversationId: { in: page.data.map((c) => c.id) } },
      orderBy: { timestamp: 'desc' },
      distinct: ['conversationId'],
      select: { conversationId: true, body: true, type: true, direction: true },
    });
    const byConv = new Map(lastMsgs.map((m) => [m.conversationId, m]));
    const now = new Date();
    return { ...page, data: page.data.map((c) => this.present(c, now, byConv.get(c.id))) };
  }

  async unreadCounts(user: AuthUser) {
    const base = await this.scope.scoped<Prisma.WaConversationWhereInput>(user, 'WaConversation', {
      unreadCount: { gt: 0 },
    });
    const [agg, conversations, mine] = await Promise.all([
      this.prisma.waConversation.aggregate({ where: base, _sum: { unreadCount: true } }),
      this.prisma.waConversation.count({ where: base }),
      user.employeeId
        ? this.prisma.waConversation.count({
            where: { AND: [base, { assignedToId: user.employeeId }] },
          })
        : Promise.resolve(0),
    ]);
    return { conversations, messages: agg._sum.unreadCount ?? 0, mine };
  }

  async get(user: AuthUser, id: string) {
    return this.present(await this.load(user, id));
  }

  async messages(user: AuthUser, id: string, q: { limit: number; cursor?: string }) {
    await this.load(user, id);
    const cur = decodeCursor<{ t: string; id: string }>(q.cursor);
    const rows = await this.prisma.waMessage.findMany({
      where: {
        conversationId: id,
        ...(cur?.t
          ? {
              OR: [
                { timestamp: { lt: new Date(cur.t) } },
                { timestamp: new Date(cur.t), id: { lt: cur.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      include: {
        sentBy: { select: { id: true, name: true } },
        message: { select: { status: true, errorCode: true } },
      },
    });
    const page = toCursorPage(rows, q.limit, (r) => ({ t: r.timestamp.toISOString(), id: r.id }));
    return {
      ...page,
      data: page.data.map(({ message, ...m }) => ({
        ...m,
        // the tick shown is the furthest of the inbox row and the delivery log row
        status: message && rank[message.status] > rank[m.status] ? message.status : m.status,
        errorCode: message?.errorCode ?? null,
      })),
    };
  }

  async markRead(user: AuthUser, id: string): Promise<void> {
    const c = await this.load(user, id);
    if (c.unreadCount === 0) return;
    await this.prisma.waConversation.update({ where: { id }, data: { unreadCount: 0 } });
    this.emitUpdate(c.branchId, id, { unreadCount: 0 });
  }

  // ------------------------------------------------------------------ reply

  /**
   * Free text inside the 24 h window, otherwise an approved UTILITY template (`422 WA_WINDOW_CLOSED` tells the UI to
   * offer one). Goes through the messaging queue, so consent, retries, cost and the delivery log all apply.
   */
  async reply(user: AuthUser, id: string, dto: ReplyDto, idempotencyKey?: string) {
    const conv = await this.load(user, id);
    const now = new Date();
    const decision = decideReply({
      lastInboundAt: conv.lastInboundAt,
      now,
      text: dto.text,
      template: dto.templateCode,
    });
    if (decision.mode === 'REJECT') {
      switch (decision.reason) {
        case 'WA_WINDOW_CLOSED':
          throw new AppException('WA_WINDOW_CLOSED', {
            templateRequired: true,
            windowExpiresAt: windowState(conv.lastInboundAt).expiresAt,
          });
        case 'TOO_LONG':
          throw new AppException('VALIDATION_FAILED', undefined, {
            errors: [{ field: 'text', code: 'MAX_LENGTH', params: { max: MAX_TEXT_LENGTH } }],
          });
        default:
          throw new AppException('VALIDATION_FAILED', undefined, {
            errors: [
              { field: 'text', code: decision.reason === 'EMPTY' ? 'REQUIRED' : 'INVALID_FORMAT' },
            ],
          });
      }
    }
    const language: Language = conv.vendor?.language ?? 'EN';
    let body: string;
    let templateCode: string | undefined;
    let payload: Record<string, unknown>;
    if (decision.mode === 'SESSION_TEXT') {
      body = (dto.text as string).trim();
      payload = { sessionText: body, conversationId: id };
    } else {
      const t = await this.pickTemplate(dto.templateCode as string, language);
      const vars = dto.vars ?? {};
      const names = t.variables.length ? t.variables : bodyVariables(t.body);
      const missing = names.find((n) => lookupVariable({ vars }, n) === undefined);
      if (missing) throw new AppException('TEMPLATE_VARIABLE_MISSING', { variable: missing });
      body = renderBody(t.body, { vars });
      templateCode = t.code;
      payload = { vars, conversationId: id };
      if (!conv.vendorContactId) throw new AppException('WA_NO_CONSENT'); // no recorded opt-in for an unknown number
    }

    const key = `wa-reply:${id}:${idempotencyKey ?? randomUUID()}`;
    const res = await this.messaging.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: key,
      recipient: conv.vendorContactId
        ? { vendorContactId: conv.vendorContactId }
        : { address: conv.contactPhone },
      templateCode,
      language: decision.mode === 'TEMPLATE' ? language : undefined,
      payload,
      entityType: 'WaConversation',
      entityId: id,
      branchId: conv.branchId ?? undefined,
      createdBy: user.id,
    });
    if (res.status === 'SUPPRESSED') throw new AppException('WA_NO_CONSENT');

    const existing = await this.prisma.waMessage.findFirst({ where: { messageId: res.messageId } });
    if (existing) return existing; // idempotent repeat
    const wm = await this.prisma.$transaction(async (tx) => {
      const m = await tx.waMessage.create({
        data: {
          conversationId: id,
          direction: 'OUT',
          type: decision.mode === 'TEMPLATE' ? 'TEMPLATE' : 'TEXT',
          body,
          status: 'QUEUED',
          messageId: res.messageId,
          sentById: user.employeeId,
          createdBy: user.id,
          timestamp: now,
          meta: templateCode ? { templateCode } : undefined,
        },
      });
      await tx.waConversation.update({
        where: { id },
        data: {
          lastOutboundAt: now,
          lastMessageAt: now,
          unreadCount: 0,
          status: 'REPLIED',
          firstRespondedAt: conv.firstRespondedAt ?? now,
          ...(!conv.assignedToId && user.employeeId
            ? { assignedTo: { connect: { id: user.employeeId } } }
            : {}),
        },
      });
      return m;
    });
    this.emitUpdate(conv.branchId, id, { status: 'REPLIED', unreadCount: 0 });
    this.realtime.emit(conv.branchId ? `branch:${conv.branchId}` : 'mgmt:company', 'wa.message', {
      conversationId: id,
      waMessageId: wm.id,
      direction: 'OUT',
      type: wm.type,
    });
    return wm;
  }

  /** An APPROVED UTILITY template in the contact's language, else in English (same rule as the sender). */
  private async pickTemplate(code: string, language: Language) {
    const find = (lang: Language) =>
      this.prisma.messageTemplate.findFirst({ where: { code, language: lang, isActive: true } });
    let t = await find(language);
    if ((!t || t.providerStatus !== 'APPROVED') && language !== 'EN') {
      const en = await find('EN');
      if (en?.providerStatus === 'APPROVED') t = en;
    }
    if (!t) throw new AppException('NOT_FOUND');
    if (t.providerStatus !== 'APPROVED')
      throw new AppException('TEMPLATE_NOT_APPROVED', { status: t.providerStatus });
    if (t.category !== 'UTILITY')
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'templateCode', code: 'ENUM', params: { values: 'UTILITY' } }],
      });
    return t;
  }

  // ------------------------------------------------------------------ assignment, status, linking

  async assign(user: AuthUser, id: string, dto: AssignDto) {
    const conv = await this.load(user, id);
    if (!dto.employeeId && !dto.branchId)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'employeeId', code: 'REQUIRED' }],
      });
    let assignedToId: string | null = conv.assignedToId;
    let branchId: string | null = conv.branchId;
    if (dto.employeeId) {
      const e = await this.prisma.employee.findFirst({
        where: { id: dto.employeeId, status: 'ACTIVE', isActive: true },
        select: { id: true, homeBranchId: true },
      });
      if (!e)
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'employeeId', code: 'REF_NOT_FOUND' }],
        });
      const target = dto.branchId ?? e.homeBranchId;
      if (target) this.scope.assertBranch(user, target);
      else if (!user.scope.company) throw new AppException('FORBIDDEN');
      assignedToId = e.id;
      branchId = target ?? branchId;
    } else if (dto.branchId) {
      this.scope.assertBranch(user, dto.branchId);
      assignedToId = null;
      branchId = dto.branchId;
    }
    const status = assignedToId ? (conv.status === 'NEW' ? 'ASSIGNED' : conv.status) : 'NEW';
    const row = await this.prisma.waConversation.update({
      where: { id },
      data: {
        assignedToId,
        branchId,
        status,
        // the reply clock restarts for the new owner
        ...(conv.firstRespondedAt ? {} : { firstResponseDueAt: conv.firstResponseDueAt }),
      },
      include: CONV_INCLUDE,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'WaConversation',
      entityId: id,
      branchId,
      before: { assignedToId: conv.assignedToId, branchId: conv.branchId },
      after: { assignedToId, branchId },
      reason: 'assign',
    });
    this.emitUpdate(branchId, id, { assignedToId, status });
    if (conv.branchId && conv.branchId !== branchId)
      this.emitUpdate(conv.branchId, id, { assignedToId, status, moved: true });
    if (assignedToId && assignedToId !== conv.assignedToId) {
      const assignee = await this.prisma.user.findUnique({
        where: { employeeId: assignedToId },
        select: { id: true },
      });
      if (assignee && assignee.id !== user.id)
        await this.notifications.notify(
          { userIds: [assignee.id] },
          {
            type: 'wa.message_assigned',
            titleKey: 'notif.wa.conversation_assigned.title',
            bodyKey: 'notif.wa.conversation_assigned.body',
            entityType: 'WaConversation',
            entityId: id,
            deepLink: `/whatsapp/${id}`,
          },
        );
    }
    return this.present(row);
  }

  async setStatus(user: AuthUser, id: string, to: 'RESOLVED' | 'REOPEN', note?: string) {
    const conv = await this.load(user, id);
    if (to === 'RESOLVED' && conv.status === 'RESOLVED')
      throw new AppException('INVALID_STATE_TRANSITION', { from: conv.status });
    if (to === 'REOPEN' && conv.status !== 'RESOLVED')
      throw new AppException('INVALID_STATE_TRANSITION', { from: conv.status });
    const status = to === 'RESOLVED' ? 'RESOLVED' : conv.assignedToId ? 'ASSIGNED' : 'NEW';
    const row = await this.prisma.waConversation.update({
      where: { id },
      data: { status },
      include: CONV_INCLUDE,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'WaConversation',
      entityId: id,
      branchId: conv.branchId,
      before: { status: conv.status },
      after: { status },
      reason: note ?? (to === 'RESOLVED' ? 'resolve' : 'reopen'),
    });
    this.emitUpdate(conv.branchId, id, { status });
    return this.present(row);
  }

  /** Links to a vendor (by id) and / or the requirement the thread is about. Records outside the caller's scope are invisible (404). */
  async link(user: AuthUser, id: string, dto: LinkDto) {
    const conv = await this.load(user, id);
    if (dto.enquiryId && dto.placementId)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'placementId', code: 'INVALID_FORMAT' }],
      });
    const data: Prisma.WaConversationUpdateInput = {};
    if (dto.enquiryId) {
      const where = await this.scope.scoped(user, 'Enquiry', { id: dto.enquiryId });
      if (!(await this.prisma.enquiry.findFirst({ where, select: { id: true } })))
        throw new AppException('NOT_FOUND');
      data.linkedEnquiry = { connect: { id: dto.enquiryId } };
      data.linkedPlacement = { disconnect: true };
    } else if (dto.placementId) {
      const where = await this.scope.scoped(user, 'Placement', { id: dto.placementId });
      if (!(await this.prisma.placement.findFirst({ where, select: { id: true } })))
        throw new AppException('NOT_FOUND');
      data.linkedPlacement = { connect: { id: dto.placementId } };
      data.linkedEnquiry = { disconnect: true };
    } else if (dto.unlinkRequirement) {
      data.linkedEnquiry = { disconnect: true };
      data.linkedPlacement = { disconnect: true };
    }
    if (dto.vendorId) {
      const v = await this.prisma.vendor.findFirst({
        where: { id: dto.vendorId, isActive: true, deletedAt: null },
        select: {
          id: true,
          vendorContacts: {
            where: { isActive: true },
            select: { id: true, mobile: true, whatsapp: true },
          },
        },
      });
      if (!v) throw new AppException('NOT_FOUND');
      const l10 = last10(conv.contactPhone);
      const contact = v.vendorContacts.find(
        (c) => last10(c.mobile) === l10 || (c.whatsapp && last10(c.whatsapp) === l10),
      );
      data.vendor = { connect: { id: v.id } };
      data.vendorContact = contact ? { connect: { id: contact.id } } : { disconnect: true };
    }
    if (!Object.keys(data).length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'enquiryId', code: 'REQUIRED' }],
      });
    const row = await this.prisma.waConversation.update({
      where: { id },
      data,
      include: CONV_INCLUDE,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'WaConversation',
      entityId: id,
      branchId: conv.branchId,
      before: {
        vendorId: conv.vendorId,
        enquiryId: conv.linkedEnquiryId,
        placementId: conv.linkedPlacementId,
      },
      after: {
        vendorId: row.vendorId,
        enquiryId: row.linkedEnquiryId,
        placementId: row.linkedPlacementId,
      },
      reason: 'link',
    });
    this.emitUpdate(conv.branchId, id, { linked: true });
    return this.present(row);
  }

  private emitUpdate(
    branchId: string | null,
    conversationId: string,
    change: Record<string, unknown>,
  ): void {
    this.realtime.emit(
      branchId ? `branch:${branchId}` : 'mgmt:company',
      'wa.conversation.updated',
      { conversationId, ...change },
    );
  }
}
