import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { differenceInSeconds } from 'date-fns';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { ScopeService } from '../../common/scope';
import { AiService } from '../ai/ai.service';
import { aiException } from '../ai/ai-errors';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import { defaultWorkingCalendar } from '../org/domain/working-hours';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { fieldError } from '../requirements/guards';
import { TimersService } from '../requirements/timers.service';
import { EmailTaskService } from '../tasks/email-task.service';
import { z } from 'zod';
import {
  AssignThreadDto,
  LinkThreadDto,
  PauseThreadDto,
  SetCategoryDto,
  ThreadListQueryDto,
  ThreadStatusDto,
} from './dto/email.dto';
import { EmailAccess } from './email-access.service';
import { emailSlaJobId, EmailSlaService } from './email-sla.service';
import { EmailFileStore } from './email-file.store';
import { LIST_CAP } from '../../common/dto/query-caps';

const VIEWER_TTL_SEC = 60;

const SUMMARY_SCHEMA = z.object({ summary: z.string().min(1).max(600) });
const SUMMARY_SYSTEM = `Task: summarise the email thread in at most 3 short sentences for an ATOL transport employee: what is asked, what was promised, what is still open.
Return JSON: {"summary"}. Use only facts in the thread. Keep tokens like <PHONE_1> unchanged.`;

/** Thread inbox, ownership, status, notes and attachments (M18 US-M18-02, 06, 07, 10). */
@Injectable()
export class EmailThreadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EmailAccess,
    private readonly scope: ScopeService,
    private readonly sla: EmailSlaService,
    private readonly tasks: EmailTaskService,
    private readonly timers: TimersService,
    private readonly calendars: WorkingCalendarService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly redis: RedisService,
    private readonly ai: AiService,
    private readonly files: EmailFileStore,
  ) {}

  private employeeOf(user: AuthUser): string {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    return user.employeeId;
  }

  // ------------------------------------------------------------------ list / get

  async list(q: ThreadListQueryDto, user: AuthUser) {
    const limit = q.limit ?? 25;
    const and: Prisma.EmailThreadWhereInput[] = [{ deletedAtSource: null }];
    if (q.accountId) and.push({ accountId: q.accountId });
    if (q.status) and.push({ status: q.status });
    if (q.assignedTo === 'me')
      and.push({ assignedToId: user.employeeId ?? '00000000-0000-0000-0000-000000000000' });
    else if (q.assignedTo === 'none') and.push({ assignedToId: null });
    else if (q.assignedTo) and.push({ assignedToId: q.assignedTo });
    if (q.clientId) and.push({ clientId: q.clientId });
    if (q.overdue !== undefined) and.push({ overdue: q.overdue });
    if (q.urgent) and.push({ urgency: 'HIGH' });
    if (q.category) and.push({ aiCategory: q.category });
    if (q.q) {
      and.push({
        OR: [
          { subject: { contains: q.q, mode: 'insensitive' } },
          { senderAddr: { contains: q.q, mode: 'insensitive' } },
          { senderName: { contains: q.q, mode: 'insensitive' } },
          {
            emailMessages: {
              some: { bodyText: { contains: q.q, mode: 'insensitive' }, isDraft: false },
            },
          },
        ],
      });
    }
    const cur = decodeCursor<{ at: string; id: string }>(q.cursor);
    if (cur) {
      const at = new Date(cur.at);
      and.push({ OR: [{ lastMessageAt: { lt: at } }, { lastMessageAt: at, id: { lt: cur.id } }] });
    }
    const where = await this.access.threadWhere(user, { AND: and });
    const rows = await this.prisma.emailThread.findMany({
      where,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        accountId: true,
        subject: true,
        status: true,
        urgency: true,
        aiCategory: true,
        categoryByUser: true,
        labels: true,
        senderAddr: true,
        senderName: true,
        summary: true,
        assignedToId: true,
        assignedTo: { select: { id: true, name: true } },
        clientId: true,
        client: { select: { id: true, name: true } },
        slaDueAt: true,
        overdue: true,
        paused: true,
        noReplyNeeded: true,
        escalationLevel: true,
        lastMessageAt: true,
        messageCount: true,
      },
    });
    return toCursorPage(rows, limit, (r) => ({ at: r.lastMessageAt?.toISOString(), id: r.id }));
  }

  async get(id: string, user: AuthUser) {
    const base = await this.access.requireThread(user, id);
    const t = await this.prisma.emailThread.findUniqueOrThrow({
      where: { id: base.id },
      include: {
        account: {
          select: { id: true, address: true, displayName: true, aiConsent: true, status: true },
        },
        assignedTo: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
        vendor: { select: { id: true, firm: true } },
        enquiry: { select: { id: true, number: true } },
        emailMessages: {
          where: {
            OR: [{ isDraft: false }, { isDraft: true, createdBy: user.id }],
          },
          orderBy: { occurredAt: 'asc' },
          include: {
            emailAttachments: {
              select: {
                id: true,
                fileName: true,
                mime: true,
                file: { select: { sizeBytes: true } },
              },
            },
            sentBy: { select: { id: true, name: true } },
          },
        },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true } } },
        },
        events: { orderBy: { createdAt: 'asc' }, take: 200 },
      },
    });
    const viewers = await this.touchViewer(id, user);
    // actor name only (no email or phone); null for system events
    const actorIds = [...new Set(t.events.map((e) => e.actorId).filter((a): a is string => !!a))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, employee: { select: { name: true } } },
        })
      : [];
    const actorById = new Map(
      actors.map((u) => [u.id, { id: u.id, name: u.employee?.name ?? '' }]),
    );
    return {
      ...t,
      events: t.events.map((e) => ({
        ...e,
        actor: e.actorId ? (actorById.get(e.actorId) ?? null) : null,
      })),
      emailMessages: t.emailMessages.map((m) => ({
        ...m,
        emailAttachments: m.emailAttachments.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          mime: a.mime,
          sizeBytes: Number(a.file.sizeBytes),
        })),
      })),
      viewers,
    };
  }

  /** Who else has the thread open right now (collision warning, US-M18-06 edge case). */
  private async touchViewer(
    threadId: string,
    user: AuthUser,
  ): Promise<{ userId: string; name: string }[]> {
    const key = `email:viewers:${threadId}`;
    const now = Date.now();
    try {
      await this.redis.cache.zadd(key, now, user.id);
      await this.redis.cache.expire(key, VIEWER_TTL_SEC * 2);
      await this.redis.cache.zremrangebyscore(key, 0, now - VIEWER_TTL_SEC * 1000);
      const ids = (await this.redis.cache.zrange(key, 0, -1)).filter((u) => u !== user.id);
      if (!ids.length) return [];
      const users = await this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, employee: { select: { name: true } } },
      });
      return users.map((u) => ({ userId: u.id, name: u.employee?.name ?? '' }));
    } catch {
      return [];
    }
  }

  // ------------------------------------------------------------------ assignment

  async assign(id: string, dto: AssignThreadDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (t.status === 'CLOSED') throw new AppException('INVALID_STATE_TRANSITION');
    const me = this.employeeOf(user);
    // own and team scopes may only hand a thread to themselves or to someone in their team
    if (dto.employeeId !== me && (user.scope.scope === 'OWN' || user.scope.scope === 'TEAM')) {
      const team = user.scope.scope === 'TEAM' ? await this.scope.teamEmployeeIds(me) : [];
      if (!team.includes(dto.employeeId)) throw new AppException('FORBIDDEN');
    }
    const emp = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, isActive: true },
      select: { id: true, homeBranchId: true, name: true },
    });
    if (!emp) throw fieldError('employeeId', 'REF_NOT_FOUND');
    if (emp.homeBranchId) this.scope.assertBranch(user, emp.homeBranchId);
    if (t.assignedToId === emp.id) return this.get(id, user);

    const now = new Date();
    const from = t.assignedToId ? now : (t.lastInboundAt ?? now);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: {
          assignedToId: emp.id,
          status: t.status === 'NEW' ? 'IN_PROGRESS' : t.status,
          noReplyNeeded: false,
        },
      });
      await tx.emailThreadEvent.create({
        data: {
          threadId: id,
          type: 'ASSIGNED',
          actorId: user.id,
          data: { from: t.assignedToId, to: emp.id, reason: dto.reason ?? null },
        },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: { assignedToId: t.assignedToId },
          after: { assignedToId: emp.id, action: 'assign' },
          reason: dto.reason,
        },
        tx,
      );
    });
    await this.sla.arm(id, from, user.id, dto.slaMinutes);
    const target = await this.prisma.user.findFirst({
      where: { employeeId: emp.id, status: 'ACTIVE' },
      select: { id: true },
    });
    if (target && target.id !== user.id) {
      await this.notifications.notify(
        { userIds: [target.id] },
        {
          type: 'email.assigned',
          titleKey: 'notif.email.assigned.title',
          bodyKey: 'notif.email.assigned.body',
          params: { subject: t.subject.slice(0, 80), sender: t.senderName ?? t.senderAddr ?? '' },
          entityType: 'EmailThread',
          entityId: id,
          deepLink: `/email/${id}`,
          dedupeKey: `email:assign:${id}:${now.getTime()}`,
        },
      );
      this.realtime.toUser(target.id, 'email.assigned', { threadId: id });
    }
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ status / pause

  async setStatus(id: string, dto: ThreadStatusDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (dto.status !== 'IN_PROGRESS' && dto.status !== 'CLOSED')
      throw new AppException('INVALID_STATE_TRANSITION');
    if (dto.status === t.status) return this.get(id, user);
    const closing = dto.status === 'CLOSED';
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: closing
          ? { status: 'CLOSED', closedAt: new Date(), overdue: false }
          : { status: 'IN_PROGRESS', closedAt: null },
      });
      await tx.emailThreadEvent.create({
        data: {
          threadId: id,
          type: closing ? 'CLOSED' : 'REOPENED',
          actorId: user.id,
          data: { reason: dto.reason ?? null },
        },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: { status: t.status },
          after: { status: dto.status, action: closing ? 'close' : 'reopen' },
          reason: dto.reason,
        },
        tx,
      );
    });
    if (closing) await this.sla.stop(id, 'CANCELLED', user.id, 'THREAD_CLOSED');
    else if (t.assignedToId) await this.sla.arm(id, new Date(), user.id);
    return this.get(id, user);
  }

  async pause(id: string, dto: PauseThreadDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (t.paused) return this.get(id, user);
    if (t.status === 'CLOSED' || t.status === 'REPLIED')
      throw new AppException('INVALID_STATE_TRANSITION');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: { paused: true, pausedAt: now, pauseReason: dto.reason },
      });
      await tx.emailThreadEvent.create({
        data: { threadId: id, type: 'PAUSED', actorId: user.id, data: { reason: dto.reason } },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: { paused: false },
          after: { paused: true, action: 'pause' },
          reason: dto.reason,
        },
        tx,
      );
    });
    await this.tasks.pause(id, user.id);
    if (t.slaDueAt) await this.timers.cancel(emailSlaJobId(id, t.slaDueAt));
    return this.get(id, user);
  }

  async resume(id: string, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    if (!t.paused || !t.pausedAt) return this.get(id, user);
    const now = new Date();
    const branchId = await this.sla.branchOf(t);
    const calendar = branchId ? await this.calendars.forBranch(branchId) : defaultWorkingCalendar();
    const task = await this.tasks.resume(id, calendar, user.id);
    const pausedSec = differenceInSeconds(now, t.pausedAt);
    let due = t.slaDueAt;
    if (task) {
      const fresh = await this.prisma.task.findUnique({
        where: { id: task.id },
        select: { dueAt: true },
      });
      due = fresh?.dueAt ?? due;
    } else if (t.slaDueAt) {
      due = new Date(t.slaDueAt.getTime() + pausedSec * 1000);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: {
          paused: false,
          pausedAt: null,
          pauseReason: null,
          pausedTotalSec: { increment: pausedSec },
          slaDueAt: due,
        },
      });
      await tx.emailThreadEvent.create({
        data: { threadId: id, type: 'RESUMED', actorId: user.id, data: { pausedSec } },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: { paused: true },
          after: { paused: false, action: 'resume', pausedSec },
        },
        tx,
      );
    });
    if (due)
      await this.timers.schedule(
        'email-sla-due',
        { threadId: id, dueMs: due.getTime() },
        emailSlaJobId(id, due),
        due,
      );
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ links / category

  async link(id: string, dto: LinkThreadDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    const data: Prisma.EmailThreadUncheckedUpdateInput = {};
    if (dto.clientId !== undefined) {
      if (
        dto.clientId &&
        !(await this.prisma.client.findUnique({
          where: { id: dto.clientId },
          select: { id: true },
        }))
      )
        throw fieldError('clientId', 'REF_NOT_FOUND');
      data.clientId = dto.clientId;
    }
    if (dto.vendorId !== undefined) {
      if (
        dto.vendorId &&
        !(await this.prisma.vendor.findUnique({
          where: { id: dto.vendorId },
          select: { id: true },
        }))
      )
        throw fieldError('vendorId', 'REF_NOT_FOUND');
      data.vendorId = dto.vendorId;
    }
    if (dto.enquiryId !== undefined) {
      if (
        dto.enquiryId &&
        !(await this.prisma.enquiry.findUnique({
          where: { id: dto.enquiryId },
          select: { id: true },
        }))
      )
        throw fieldError('enquiryId', 'REF_NOT_FOUND');
      data.enquiryId = dto.enquiryId;
    }
    if (dto.placementId !== undefined) {
      if (
        dto.placementId &&
        !(await this.prisma.placement.findUnique({
          where: { id: dto.placementId },
          select: { id: true },
        }))
      )
        throw fieldError('placementId', 'REF_NOT_FOUND');
      data.placementId = dto.placementId;
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({ where: { id }, data });
      await tx.emailThreadEvent.create({
        data: { threadId: id, type: 'LINKED', actorId: user.id, data: { ...dto } },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: {
            clientId: t.clientId,
            vendorId: t.vendorId,
            enquiryId: t.enquiryId,
            placementId: t.placementId,
          },
          after: { ...dto, action: 'link' },
        },
        tx,
      );
    });
    return this.get(id, user);
  }

  /** A person overrides the AI category (US-M18-03 AC3): wins from now on and restarts the timer by the new category. */
  async setCategory(id: string, dto: SetCategoryDto, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id },
        data: { aiCategory: dto.category, categoryByUser: true },
      });
      await tx.emailThreadEvent.create({
        data: {
          threadId: id,
          type: 'CATEGORY',
          actorId: user.id,
          data: { from: t.aiCategory, to: dto.category },
        },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: id,
          before: { aiCategory: t.aiCategory },
          after: { aiCategory: dto.category, action: 'categorise' },
        },
        tx,
      );
    });
    if (
      t.assignedToId &&
      t.slaStartedAt &&
      !t.paused &&
      (t.status === 'NEW' || t.status === 'IN_PROGRESS')
    )
      await this.sla.arm(id, t.slaStartedAt, user.id);
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ notes

  async notes(id: string, user: AuthUser) {
    await this.access.requireThread(user, id);
    return this.prisma.emailNote.findMany({
      take: LIST_CAP,
      where: { threadId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { id: true, name: true } } },
    });
  }

  async addNote(id: string, body: string, user: AuthUser) {
    await this.access.requireThread(user, id);
    const author = this.employeeOf(user);
    return this.prisma.$transaction(async (tx) => {
      const note = await tx.emailNote.create({
        data: { threadId: id, authorId: author, body, createdBy: user.id },
        include: { author: { select: { id: true, name: true } } },
      });
      await this.audit.record(
        { action: 'CREATE', entity: 'EmailNote', entityId: note.id, after: { threadId: id } },
        tx,
      );
      return note;
    });
  }

  // ------------------------------------------------------------------ attachments

  async downloadAttachment(attachmentId: string, user: AuthUser) {
    const a = await this.prisma.emailAttachment.findUnique({
      where: { id: attachmentId },
      include: { message: { select: { threadId: true } } },
    });
    if (!a) throw new AppException('NOT_FOUND');
    await this.access.requireThread(user, a.message.threadId);
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'EmailAttachment',
      entityId: a.id,
      after: { action: 'download', fileName: a.fileName },
    });
    return this.files.read(a.fileId);
  }

  // ------------------------------------------------------------------ AI helpers

  /** Thread summary on demand (US-M18-03, feature `email.summarise`). Suggestion only; stored on the thread. */
  async summarise(id: string, user: AuthUser) {
    const t = await this.access.requireThread(user, id);
    const msgs = await this.prisma.emailMessage.findMany({
      where: { threadId: id, isDraft: false },
      orderBy: { occurredAt: 'asc' },
      take: 12,
      select: { direction: true, fromAddr: true, bodyText: true, occurredAt: true },
    });
    const names = [t.senderName ?? ''].filter(Boolean);
    const content = msgs
      .map(
        (m) =>
          `[${m.direction === 'IN' ? 'received' : 'sent'} ${m.occurredAt.toISOString()}]\n${m.bodyText.slice(0, 1500)}`,
      )
      .join('\n---\n');
    const res = await this.ai.run({
      feature: 'email.summarise',
      system: SUMMARY_SYSTEM,
      content,
      schema: SUMMARY_SCHEMA,
      maxTokens: 300,
      temperature: 0.1,
      source: 'email',
      sourceConsent: t.account.aiConsent,
      userId: user.id,
      entity: { type: 'EmailThread', id },
      mask: { names },
    });
    if (!res.ok) throw aiException(res.reason);
    const summary = res.unmask(res.data.summary);
    await this.prisma.emailThread.update({ where: { id }, data: { summary } });
    return { summary, requestId: res.requestId };
  }
}
