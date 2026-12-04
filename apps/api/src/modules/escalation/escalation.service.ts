import { Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EscalationReason, Prisma, Task } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { OrgTreeService } from '../org/org-tree.service';
import { TimersService } from '../requirements/timers.service';
import { ACTIVE_TASK, RUNNING_TASK } from '../tasks/domain/task.machine';
import { LEVEL_TARGET_RANK, MAX_LEVEL, TaskPolicy, taskJobIds } from '../tasks/domain/ladder';
import { Channel, ChainPerson, mergeChain, pickTargets } from './domain/chain';
import { loadRequirementInfo } from './requirement-info';
import { TaskLog } from './task-log.service';
import { TaskNotifier } from './task-notifier.service';
import { TaskTimers } from './task-timers.service';

export type FireStatus =
  | 'FIRED'
  | 'STALE'
  | 'INACTIVE'
  | 'ACK_SKIP'
  | 'ALREADY'
  | 'DUPLICATE'
  | 'CLOSED'
  | 'NO_TARGET'
  | 'NOT_FOUND';

export interface FireResult {
  status: FireStatus;
  level?: number;
  targetEmployeeId?: string;
  notified?: string[];
  skipped?: { rank: number; reason: string }[];
  exhausted?: boolean;
}

export interface FireOptions {
  /** Manual escalation ("need help" / escalate now): skips the stale-version and acknowledgement checks. */
  manual?: { actorId: string; reason: string };
}

const SWEEP_EVERY_MS = 10 * 60_000;
const SWEEP_BATCH = 2000;

/**
 * The escalation processor (docs/architecture/04 section 4.4): every BullMQ job re-reads the task, exits when it is stale
 * (older `timerVersion`), inactive, acknowledged (for acknowledgement levels) or already fired, then writes the
 * `task_escalations` row (unique per task and level, so a double run is a no-op), raises the level, audits, notifies the
 * person found on the CURRENT reporting line (switched-off and vacant levels skipped) and emits a socket event.
 */
@Injectable()
export class EscalationService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(EscalationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: OrgTreeService,
    private readonly timers: TimersService,
    private readonly taskTimers: TaskTimers,
    private readonly notifier: TaskNotifier,
    private readonly log: TaskLog,
    private readonly cls: ClsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const run = <T>(fn: () => Promise<T>) => this.cls.run(fn).then(() => undefined);
    this.timers.register('task-ack-due', (p) =>
      run(() => this.fire(String(p['taskId']), 0, Number(p['timerVersion']))),
    );
    this.timers.register('escalate', (p) =>
      run(() => this.fire(String(p['taskId']), Number(p['level']), Number(p['timerVersion']))),
    );
    this.timers.register('task-pause-due', (p) =>
      run(() => this.pauseAlert(String(p['taskId']), Number(p['timerVersion']))),
    );
    this.timers.register('task-sweep', () => run(() => this.sweep()));
  }

  /** A missed job is recovered at startup (US-M07-03) and every 10 minutes (docs/architecture/04 section 4.6). */
  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    await this.timers.scheduleRepeat('task-sweep', 'task-sweep', SWEEP_EVERY_MS);
    void this.sweep().catch((e) => this.logger.error(`startup sweep failed: ${String(e)}`));
  }

  // ------------------------------------------------------------------ chain

  /** The people above the assignee, by authority (BM first): org resolver steps plus branch / region / zone head fallbacks. */
  async resolvePeople(
    task: Pick<Task, 'assigneeId' | 'branchId'>,
    at = new Date(),
  ): Promise<ChainPerson[]> {
    const chain = await this.tree.resolveChain(task.assigneeId, at);
    const steps: ChainPerson[] = chain.steps.map((s) => ({
      employeeId: s.employeeId,
      name: s.name,
      levelRank: s.levelRank,
      mobile: s.mobile,
    }));
    return mergeChain(steps, await this.fallbacks(task), new Set([task.assigneeId]));
  }

  private async fallbacks(task: Pick<Task, 'assigneeId' | 'branchId'>): Promise<ChainPerson[]> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: task.branchId },
      select: {
        managerEmployeeId: true,
        region: { select: { managerEmployeeId: true } },
        zone: { select: { headEmployeeId: true } },
      },
    });
    const ids = [
      branch?.managerEmployeeId,
      branch?.region.managerEmployeeId,
      branch?.zone.headEmployeeId,
    ].filter((x): x is string => !!x);
    if (!ids.length) return [];
    const assignee = await this.prisma.employee.findUnique({
      where: { id: task.assigneeId },
      select: { verticalId: true },
    });
    const off = new Set(
      (
        await this.prisma.verticalLevel.findMany({
          where: { verticalId: assignee?.verticalId, isEnabled: false },
          select: { level: { select: { rank: true } } },
        })
      ).map((v) => v.level.rank),
    );
    const rows = await this.prisma.employee.findMany({
      where: { id: { in: ids }, deletedAt: null, isActive: true, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        mobile: true,
        designation: { select: { level: { select: { rank: true, isActive: true } } } },
      },
    });
    return rows
      .filter((r) => r.designation.level.isActive && !off.has(r.designation.level.rank))
      .map((r) => ({
        employeeId: r.id,
        name: r.name,
        levelRank: r.designation.level.rank,
        mobile: r.mobile,
      }));
  }

  // ------------------------------------------------------------------ fire

  async fire(
    taskId: string,
    level: number,
    timerVersion: number,
    opts: FireOptions = {},
  ): Promise<FireResult> {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { taskEscalations: { select: { level: true, notifiedIds: true } } },
    });
    if (!task) return { status: 'NOT_FOUND' };
    if (!opts.manual && task.timerVersion !== timerVersion) return { status: 'STALE' };
    if (!RUNNING_TASK.includes(task.status)) return { status: 'INACTIVE' };
    const policy = task.policy as unknown as TaskPolicy;
    const def = policy.levels.find((l) => l.level === level);
    const acknowledged = task.status === 'ACKNOWLEDGED' || !!task.acknowledgedAt;
    if (!opts.manual && def?.phase === 'ACK' && acknowledged) return { status: 'ACK_SKIP', level };
    if (level > 0 && level <= task.escalationLevel) return { status: 'ALREADY', level };
    if (task.taskEscalations.some((e) => e.level === level)) return { status: 'ALREADY', level };

    if (!opts.manual) {
      const info = await loadRequirementInfo(this.prisma, task);
      if (!info.alive) {
        await this.cancelTask(task.id, 'REQUIREMENT_CLOSED');
        return { status: 'CLOSED', level };
      }
    }

    // who is told
    let targetId: string;
    let notified: string[];
    // staff who also get the WhatsApp alert (ladder recipients with that channel)
    let whatsappTo: string[] = [];
    let skipped: { rank: number; reason: string }[] = [];
    let exhausted = false;
    if (level === 0) {
      const ids = [task.assigneeId, task.backupId].filter((x): x is string => !!x);
      const active = await this.prisma.employee.findMany({
        where: {
          id: { in: ids },
          isActive: true,
          deletedAt: null,
          status: { in: ['ACTIVE', 'ON_LEAVE'] },
        },
        select: { id: true },
      });
      notified = active.map((a) => a.id);
      targetId = notified.includes(task.assigneeId)
        ? task.assigneeId
        : (notified[0] ?? task.assigneeId);
    } else {
      const people = await this.resolvePeople(task);
      const already = new Set<string>([task.assigneeId]);
      if (task.backupId) already.add(task.backupId);
      for (const e of task.taskEscalations) for (const n of e.notifiedIds) already.add(n);
      const wanted = def?.recipients?.length
        ? def.recipients
        : [
            {
              rank: def?.targetRank ?? (LEVEL_TARGET_RANK[Math.min(level, MAX_LEVEL)] as number),
              channels: ['PUSH' as Channel],
            },
          ];
      const pick = pickTargets(people, wanted, already);
      if (!pick.picked.length) {
        this.logger.warn(`task ${task.id} level ${level}: no one to escalate to (chain empty)`);
        await this.prisma.$transaction(async (tx) => {
          await this.log.event(tx, task.id, 'ESCALATION_NO_TARGET', null, { level });
          await this.log.record(tx, {
            taskId: task.id,
            branchId: task.branchId,
            action: 'escalation_no_target',
            data: { level, alert: 'ESCALATION_CHAIN_EXHAUSTED' },
            system: true,
          });
        });
        return { status: 'NO_TARGET', level };
      }
      targetId = (pick.picked[0] as (typeof pick.picked)[number]).person.employeeId;
      notified = pick.picked.map((p) => p.person.employeeId);
      whatsappTo = pick.picked
        .filter((p) => p.channels.includes('WHATSAPP'))
        .map((p) => p.person.employeeId);
      skipped = pick.skipped;
      exhausted = pick.exhausted;
    }

    const now = new Date();
    const reason: EscalationReason = opts.manual ? 'MANUAL' : (def?.reason ?? 'ACK_OVERDUE');
    const jobId = opts.manual
      ? `man_${task.id}_${level}`.slice(0, 80)
      : taskJobIds.level(task.id, level, task.timerVersion);
    const overdue = level >= MAX_LEVEL || task.dueAt.getTime() <= now.getTime();

    const fired = await this.prisma.$transaction(async (tx) => {
      const created = await tx.taskEscalation.createMany({
        data: [
          {
            taskId: task.id,
            level,
            reason,
            targetEmployeeId: targetId,
            notifiedIds: notified,
            skippedLevels: skipped.length
              ? (skipped as unknown as Prisma.InputJsonValue)
              : undefined,
            jobId,
            firedAt: now,
            createdBy: opts.manual?.actorId,
          },
        ],
        skipDuplicates: true,
      });
      if (!created.count) return false;
      if (level > 0) {
        await tx.task.updateMany({
          where: { id: task.id, escalationLevel: { lt: level } },
          data: { escalationLevel: level, ...(overdue ? { overdue: true } : {}) },
        });
      } else if (overdue) {
        await tx.task.update({ where: { id: task.id }, data: { overdue: true } });
      }
      await this.log.event(
        tx,
        task.id,
        level === 0 ? 'REMINDER' : 'ESCALATED',
        opts.manual?.actorId ?? null,
        {
          level,
          reason,
          targetEmployeeId: targetId,
          skipped,
          exhausted,
          ...(opts.manual ? { note: opts.manual.reason } : {}),
        },
      );
      await this.log.record(tx, {
        taskId: task.id,
        branchId: task.branchId,
        action: level === 0 ? 'reminder' : 'escalate',
        from: task.status,
        to: task.status,
        reason: opts.manual?.reason,
        data: { level, reason, targetEmployeeId: targetId, skipped, exhausted },
        system: !opts.manual,
      });
      return true;
    });
    if (!fired) return { status: 'DUPLICATE', level };

    const info = await loadRequirementInfo(this.prisma, task);
    const payload = {
      taskId: task.id,
      level,
      reqNo: info.number,
      kind: info.kind,
      branchId: task.branchId,
      overdue,
    };
    await this.notifier.push(
      notified,
      level === 0 ? 'task_ack_overdue' : 'escalation_alert',
      `esc:${task.id}:${level}`,
      payload,
      { type: 'Task', id: task.id },
    );
    if (whatsappTo.length)
      await this.notifier.push(
        whatsappTo,
        'escalation_alert',
        `esc:${task.id}:${level}`,
        payload,
        { type: 'Task', id: task.id },
        'WHATSAPP',
      );
    // email reply tasks use the email texts (EV-37); every other task keeps the requirement texts
    const email = info.kind === 'EMAIL';
    await this.notifier.inApp(notified, {
      type: email
        ? level === 0
          ? 'email.reminder'
          : 'email.reply_overdue'
        : level === 0
          ? 'task.ack_overdue'
          : 'escalation.raised',
      titleKey: email
        ? level === 0
          ? 'notif.email.reminder.title'
          : 'notif.email.reply_overdue.title'
        : level === 0
          ? 'notif.task.ack_overdue.title'
          : 'notif.escalation.raised.title',
      bodyKey: email
        ? level === 0
          ? 'notif.email.reminder.body'
          : 'notif.email.reply_overdue.body'
        : level === 0
          ? 'notif.task.ack_overdue.body'
          : 'notif.escalation.raised.body',
      params: email ? { subject: info.number ?? '', level } : { reqNo: info.number ?? '', level },
      severity: 'CRITICAL',
      entityType: 'Task',
      entityId: task.id,
      deepLink: `/tasks/${task.id}`,
      requiresAck: level > 0,
      dedupeKey: `esc:${task.id}:${level}`,
    });
    await this.notifier.hint(
      [...notified, task.assigneeId, ...(task.backupId ? [task.backupId] : [])],
      task.branchId,
      level === 0 ? 'task.reminder' : 'task.escalated',
      payload,
    );
    return { status: 'FIRED', level, targetEmployeeId: targetId, notified, skipped, exhausted };
  }

  // ------------------------------------------------------------------ pause limit, cancel, sweep

  /** A task paused longer than `tasks.pauseAlertMin` alerts the Branch Manager (US-M07-07 AC3). */
  async pauseAlert(taskId: string, timerVersion: number): Promise<'ALERTED' | 'SKIPPED'> {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task || task.timerVersion !== timerVersion || task.status !== 'PAUSED') return 'SKIPPED';
    const people = await this.resolvePeople(task);
    const bm = people.find((p) => p.levelRank === 8) ?? people[0];
    if (!bm) return 'SKIPPED';
    const info = await loadRequirementInfo(this.prisma, task);
    await this.notifier.push(
      [bm.employeeId],
      'task_pause_limit',
      `pause:${task.id}:v${timerVersion}`,
      { taskId: task.id, reqNo: info.number, kind: info.kind, branchId: task.branchId },
      { type: 'Task', id: task.id },
    );
    await this.prisma.$transaction(async (tx) => {
      await this.log.event(tx, task.id, 'PAUSE_LIMIT_ALERT', null, { notified: bm.employeeId });
      await this.log.record(tx, {
        taskId: task.id,
        branchId: task.branchId,
        action: 'pause_limit_alert',
        data: { notified: bm.employeeId },
        system: true,
      });
    });
    return 'ALERTED';
  }

  /** Stops a task whose requirement was cancelled / closed (history kept, jobs removed). */
  async cancelTask(
    taskId: string,
    reason: string,
    actorId: string | null = null,
  ): Promise<boolean> {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task || !ACTIVE_TASK.includes(task.status)) return false;
    const nextVersion = task.timerVersion + 1;
    const r = await this.prisma.$transaction(async (tx) => {
      const upd = await tx.task.updateMany({
        where: { id: task.id, status: task.status },
        data: { status: 'CANCELLED', timerVersion: nextVersion },
      });
      if (!upd.count) return false;
      await this.log.event(tx, task.id, 'CANCELLED', actorId, { reason });
      await this.log.record(tx, {
        taskId: task.id,
        branchId: task.branchId,
        action: 'cancel',
        from: task.status,
        to: 'CANCELLED',
        reason,
        system: !actorId,
        kind: 'UPDATE',
      });
      return true;
    });
    if (r) await this.taskTimers.cancelVersion(task.id, task.timerVersion);
    return r;
  }

  /** Repairs missing jobs of every live task and flags overdue ones. */
  async sweep(): Promise<{ checked: number; repaired: number; closed: number; overdue: number }> {
    const now = new Date();
    const tasks = await this.prisma.task.findMany({
      where: { status: { in: [...ACTIVE_TASK] } },
      orderBy: { updatedAt: 'asc' },
      take: SWEEP_BATCH,
    });
    let repaired = 0;
    let closed = 0;
    let overdue = 0;
    for (const t of tasks) {
      try {
        const info = await loadRequirementInfo(this.prisma, t);
        if (!info.alive) {
          if (await this.cancelTask(t.id, 'REQUIREMENT_CLOSED')) closed++;
          continue;
        }
        repaired += await this.taskTimers.repair(t);
        if (!t.overdue && t.dueAt <= now && RUNNING_TASK.includes(t.status)) {
          await this.prisma.task.update({ where: { id: t.id }, data: { overdue: true } });
          overdue++;
        }
      } catch (e) {
        this.logger.error(`sweep task ${t.id} failed: ${String(e)}`);
      }
    }
    if (repaired || closed)
      this.logger.log({ checked: tasks.length, repaired, closed }, 'task sweep');
    return { checked: tasks.length, repaired, closed, overdue };
  }
}
