import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EmailThread } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { TaskNotifier } from '../escalation/task-notifier.service';
import { defaultWorkingCalendar } from '../org/domain/working-hours';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { TimersService } from '../requirements/timers.service';
import { EmailTaskService } from '../tasks/email-task.service';
import { slaMinutesFor, buildEmailPolicy } from './domain/sla';
import type { EmailCategory } from '../config/ai-email-settings';

export const emailSlaJobId = (threadId: string, due: Date) => `emsla_${threadId}_${due.getTime()}`;

/**
 * Reply timers (M18 US-M18-05, 07, ATOL-503). The timer length comes from the category (settings `email.sla.minutes`,
 * branch overridable) and runs in the owner's branch working hours. Two layers of BullMQ delayed jobs on the shared
 * `timers` queue: the EMAIL_REPLY task ladder (reminder at 75 %, Branch Manager at 100 %, up to the GM) and one
 * `email-sla-due` job that flags the thread overdue. Every job re-reads the thread and exits when it is stale.
 */
@Injectable()
export class EmailSlaService implements OnModuleInit {
  private readonly logger = new Logger(EmailSlaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly calendars: WorkingCalendarService,
    private readonly tasks: EmailTaskService,
    private readonly timers: TimersService,
    private readonly notifier: TaskNotifier,
    private readonly audit: AuditService,
    private readonly cls: ClsService,
  ) {}

  onModuleInit(): void {
    this.timers.register('email-sla-due', (p) =>
      this.cls
        .run(() => this.onDue(String(p['threadId']), Number(p['dueMs'])))
        .then(() => undefined),
    );
  }

  /** Branch whose calendar and escalation chain apply: the owner's home branch, else the mailbox branch. */
  async branchOf(thread: Pick<EmailThread, 'assignedToId' | 'accountId'>): Promise<string | null> {
    if (thread.assignedToId) {
      const e = await this.prisma.employee.findUnique({
        where: { id: thread.assignedToId },
        select: { homeBranchId: true },
      });
      if (e?.homeBranchId) return e.homeBranchId;
    }
    const a = await this.prisma.emailAccount.findUnique({
      where: { id: thread.accountId },
      select: { branchId: true },
    });
    return a?.branchId ?? null;
  }

  private async calendar(branchId: string | null) {
    return branchId ? this.calendars.forBranch(branchId) : defaultWorkingCalendar();
  }

  /**
   * (Re)starts the timer from `from` (arrival or reassignment): sets sla fields, opens the EMAIL_REPLY task and
   * schedules the overdue job. Returns null when the thread needs no timer (no owner, closed, no reply needed).
   */
  async arm(
    threadId: string,
    from: Date,
    actorId: string | null = null,
    overrideMin?: number,
  ): Promise<Date | null> {
    const t = await this.prisma.emailThread.findUnique({
      where: { id: threadId },
      include: { account: { select: { defaultSlaMinutes: true, branchId: true } } },
    });
    if (!t || t.noReplyNeeded || !t.assignedToId || t.status === 'CLOSED' || t.status === 'REPLIED')
      return null;
    const branchId = await this.branchOf(t);
    const ctx = branchId ? { branchId } : {};
    const [table, cfg] = await Promise.all([
      this.settings.get('email.sla.minutes', ctx),
      this.settings.get('email.escalation', ctx),
    ]);
    const slaMin =
      overrideMin ??
      slaMinutesFor(t.aiCategory as EmailCategory | null, table, t.account.defaultSlaMinutes);
    // same arrival time and length: nothing to restart (classification often confirms the default)
    if (
      t.slaStartedAt?.getTime() === from.getTime() &&
      t.slaMinutes === slaMin &&
      t.slaDueAt &&
      !t.paused &&
      !overrideMin
    )
      return t.slaDueAt;
    const calendar = cfg.respectWorkingHours ? await this.calendar(branchId) : null;
    const built = buildEmailPolicy({ from, slaMin, cfg, calendar });
    await this.prisma.emailThread.update({
      where: { id: t.id },
      data: {
        slaMinutes: slaMin,
        slaStartedAt: from,
        slaDueAt: built.dueAt,
        overdue: false,
        escalationLevel: 0,
        paused: false,
        pausedAt: null,
      },
    });
    if (branchId) {
      const backup = await this.prisma.employee.findUnique({
        where: { id: t.assignedToId },
        select: { backupId: true },
      });
      await this.tasks.open({
        threadId: t.id,
        assigneeId: t.assignedToId,
        backupId: backup?.backupId ?? null,
        branchId,
        policy: built.policy,
        dueAt: built.dueAt,
        priority: t.urgency === 'HIGH' ? 'URGENT' : 'NORMAL',
        actorId,
      });
    }
    await this.timers.schedule(
      'email-sla-due',
      { threadId: t.id, dueMs: built.dueAt.getTime() },
      emailSlaJobId(t.id, built.dueAt),
      built.dueAt,
    );
    return built.dueAt;
  }

  /** The thread was answered, closed or needs no reply: stop every clock (history of escalations is kept). */
  async stop(
    threadId: string,
    to: 'COMPLETED' | 'CANCELLED',
    actorId: string | null,
    reason: string,
  ): Promise<void> {
    const t = await this.prisma.emailThread.findUnique({
      where: { id: threadId },
      select: { slaDueAt: true },
    });
    await this.tasks.finish(threadId, to, actorId, reason);
    if (t?.slaDueAt) await this.timers.cancel(emailSlaJobId(threadId, t.slaDueAt));
  }

  /** Overdue job. Returns what happened (tests assert on it). */
  async onDue(threadId: string, dueMs: number): Promise<'OVERDUE' | 'STALE'> {
    const t = await this.prisma.emailThread.findUnique({ where: { id: threadId } });
    if (
      !t ||
      !t.slaDueAt ||
      t.slaDueAt.getTime() !== dueMs ||
      t.paused ||
      t.noReplyNeeded ||
      (t.status !== 'NEW' && t.status !== 'IN_PROGRESS')
    )
      return 'STALE';
    if (t.overdue) return 'STALE';
    await this.markOverdue(t);
    return 'OVERDUE';
  }

  private async markOverdue(t: EmailThread): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({ where: { id: t.id }, data: { overdue: true } });
      await tx.emailThreadEvent.create({
        data: { threadId: t.id, type: 'OVERDUE', data: { slaDueAt: t.slaDueAt?.toISOString() } },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailThread',
          entityId: t.id,
          actorRole: 'SYSTEM',
          before: { overdue: false },
          after: { overdue: true, action: 'sla_breached' },
        },
        tx,
      );
    });
    if (!t.assignedToId) return;
    await this.notifier.inApp([t.assignedToId], {
      type: 'email.reply_overdue',
      titleKey: 'notif.email.reply_overdue.title',
      bodyKey: 'notif.email.reply_overdue.body',
      params: { subject: t.subject.slice(0, 80), level: 0 },
      severity: 'CRITICAL',
      entityType: 'EmailThread',
      entityId: t.id,
      deepLink: `/email/${t.id}`,
      dedupeKey: `email:overdue:${t.id}:${t.slaDueAt?.getTime() ?? 0}`,
    });
    const branchId = await this.branchOf(t);
    if (branchId)
      await this.notifier.hint([t.assignedToId], branchId, 'email.overdue', { threadId: t.id });
  }

  /** Safety net run by the scheduler tick: flags threads whose job was lost (Redis flush, downtime). */
  async sweepOverdue(now = new Date()): Promise<number> {
    const rows = await this.prisma.emailThread.findMany({
      where: {
        overdue: false,
        paused: false,
        noReplyNeeded: false,
        status: { in: ['NEW', 'IN_PROGRESS'] },
        slaDueAt: { lte: now },
      },
      take: 200,
    });
    for (const t of rows) await this.markOverdue(t).catch((e) => this.logger.warn(String(e)));
    return rows.length;
  }
}
