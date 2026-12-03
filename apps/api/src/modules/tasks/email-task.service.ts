import { Injectable } from '@nestjs/common';
import { Prisma, Priority, Task } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TaskLog } from '../escalation/task-log.service';
import { TaskTimers } from '../escalation/task-timers.service';
import { BranchCalendar } from '../org/domain/working-hours';
import { ackDueOf, shiftPolicy, TaskPolicy } from './domain/ladder';
import { ACTIVE_TASK } from './domain/task.machine';

export interface OpenEmailTask {
  threadId: string;
  assigneeId: string;
  backupId?: string | null;
  branchId: string;
  policy: TaskPolicy;
  dueAt: Date;
  priority?: Priority;
  actorId?: string | null;
}

/**
 * EMAIL_REPLY tasks (M18 US-M18-02, 05, 07): one live task per thread, owned by the thread owner, running the
 * email escalation ladder on the shared BullMQ `timers` queue through `TaskTimers` (same delayed jobs, deterministic
 * ids and `timerVersion` staleness check as every other task). Reassigning cancels the old task (history is kept)
 * and opens a new one whose timer starts at the reassignment.
 */
@Injectable()
export class EmailTaskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly timers: TaskTimers,
    private readonly log: TaskLog,
  ) {}

  private live(threadId: string) {
    return this.prisma.task.findFirst({
      where: { emailThreadId: threadId, type: 'EMAIL_REPLY', status: { in: [...ACTIVE_TASK] } },
    });
  }

  /** Opens the thread's task, replacing a live one. Returns the new task. */
  async open(i: OpenEmailTask): Promise<Task> {
    const old = await this.live(i.threadId);
    const task = await this.prisma.$transaction(async (tx) => {
      if (old) {
        await tx.task.update({
          where: { id: old.id },
          data: { status: 'CANCELLED', timerVersion: { increment: 1 } },
        });
        await this.log.event(tx, old.id, 'REASSIGNED', i.actorId ?? null, {
          from: { assigneeId: old.assigneeId },
          to: { assigneeId: i.assigneeId },
        });
        await this.log.record(tx, {
          taskId: old.id,
          branchId: old.branchId,
          action: 'reassign',
          from: old.status,
          to: 'CANCELLED',
          data: { newAssigneeId: i.assigneeId },
          system: !i.actorId,
        });
      }
      const t = await tx.task.create({
        data: {
          type: 'EMAIL_REPLY',
          emailThreadId: i.threadId,
          assigneeId: i.assigneeId,
          backupId: i.backupId ?? null,
          branchId: i.branchId,
          priority: i.priority ?? 'NORMAL',
          ackDueAt: ackDueOf(i.policy),
          dueAt: i.dueAt,
          policy: i.policy as unknown as Prisma.InputJsonValue,
          createdBy: i.actorId ?? undefined,
        },
      });
      await this.log.event(tx, t.id, 'CREATED', i.actorId ?? null, {
        assigneeId: t.assigneeId,
        threadId: i.threadId,
      });
      await this.log.record(tx, {
        taskId: t.id,
        branchId: t.branchId,
        action: 'create',
        to: 'OPEN',
        data: { type: 'EMAIL_REPLY', threadId: i.threadId, assigneeId: t.assigneeId },
        system: !i.actorId,
        kind: 'CREATE',
      });
      return t;
    });
    if (old) await this.timers.cancelVersion(old.id, old.timerVersion);
    await this.timers.schedule(task);
    return task;
  }

  /** The thread was answered or closed: the task completes and its jobs are removed (escalation stops, history stays). */
  async finish(
    threadId: string,
    to: 'COMPLETED' | 'CANCELLED',
    actorId: string | null,
    reason: string,
  ): Promise<boolean> {
    const t = await this.live(threadId);
    if (!t) return false;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: t.id },
        data: {
          status: to,
          timerVersion: { increment: 1 },
          ...(to === 'COMPLETED' ? { completedAt: now } : {}),
        },
      });
      await this.log.event(tx, t.id, to, actorId, { reason });
      await this.log.record(tx, {
        taskId: t.id,
        branchId: t.branchId,
        action: to === 'COMPLETED' ? 'complete' : 'cancel',
        from: t.status,
        to,
        reason,
        system: !actorId,
      });
    });
    await this.timers.cancelVersion(t.id, t.timerVersion);
    return true;
  }

  /** Paused threads do not escalate (US-M18-07 edge case): clocks stop, the pause alert may fire. */
  async pause(threadId: string, actorId: string | null): Promise<Task | null> {
    const t = await this.live(threadId);
    if (!t || t.status === 'PAUSED') return t;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: t.id },
        data: { status: 'PAUSED', pausedAt: now, timerVersion: { increment: 1 } },
      });
      await this.log.event(tx, t.id, 'PAUSED', actorId, { source: 'email' });
      await this.log.record(tx, {
        taskId: t.id,
        branchId: t.branchId,
        action: 'pause',
        from: t.status,
        to: 'PAUSED',
        system: !actorId,
      });
    });
    await this.timers.cancelVersion(t.id, t.timerVersion);
    const next = await this.prisma.task.findUniqueOrThrow({ where: { id: t.id } });
    await this.timers.schedule(next);
    return next;
  }

  /** Re-times every level that has not fired by the working (or wall) time the clock was stopped. */
  async resume(threadId: string, calendar: BranchCalendar | null, actorId: string | null) {
    const t = await this.prisma.task.findFirst({
      where: { emailThreadId: threadId, type: 'EMAIL_REPLY', status: 'PAUSED' },
    });
    if (!t || !t.pausedAt) return null;
    const now = new Date();
    const fired = new Set(
      (
        await this.prisma.taskEscalation.findMany({
          where: { taskId: t.id },
          select: { level: true },
        })
      ).map((e) => e.level),
    );
    const policy = shiftPolicy(t.policy as unknown as TaskPolicy, calendar, t.pausedAt, now, fired);
    const dueLevel = policy.levels.find((l) => l.level === 1);
    const pausedSec = Math.round((now.getTime() - t.pausedAt.getTime()) / 1000);
    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: t.id },
        data: {
          status: 'OPEN',
          pausedAt: null,
          pausedTotalSec: { increment: pausedSec },
          policy: policy as unknown as Prisma.InputJsonValue,
          ackDueAt: ackDueOf(policy),
          dueAt: dueLevel ? new Date(dueLevel.fireAt) : t.dueAt,
          timerVersion: { increment: 1 },
        },
      });
      await this.log.event(tx, t.id, 'RESUMED', actorId, { pausedSec });
      await this.log.record(tx, {
        taskId: t.id,
        branchId: t.branchId,
        action: 'resume',
        from: 'PAUSED',
        to: 'OPEN',
        data: { pausedSec },
        system: !actorId,
      });
    });
    await this.timers.cancelVersion(t.id, t.timerVersion);
    const next = await this.prisma.task.findUniqueOrThrow({ where: { id: t.id } });
    await this.timers.schedule(next);
    return next;
  }
}
