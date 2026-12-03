import { Injectable, Logger } from '@nestjs/common';
import { Task } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { TimerJobName, TimersService } from '../requirements/timers.service';
import { RUNNING_TASK } from '../tasks/domain/task.machine';
import { jobNameOf, pendingLevels, TaskPolicy, taskJobIds } from '../tasks/domain/ladder';

const MAX_LEVEL = 4;

/**
 * Puts a task's ladder on the BullMQ `timers` queue as delayed jobs with deterministic ids (docs/architecture/04 sections
 * 1 and 4.3): `ack_{taskId}_v{n}` (level 0) and `esc_{taskId}_{level}_v{n}`. The fire times were computed from branch
 * working hours and holidays when the task was created or resumed; here they are only turned into delays. The caller
 * has already bumped `timerVersion` when something changed, so jobs of older versions are stale and exit early.
 */
@Injectable()
export class TaskTimers {
  private readonly logger = new Logger(TaskTimers.name);

  constructor(
    private readonly timers: TimersService,
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Every job id a task could have at `version` (used for cancelling and for the sweeper). */
  jobIdsFor(taskId: string, version: number): string[] {
    const ids = [taskJobIds.ack(taskId, version), taskJobIds.pause(taskId, version)];
    for (let l = 1; l <= MAX_LEVEL; l++) ids.push(taskJobIds.escalate(taskId, l, version));
    return ids;
  }

  async cancelVersion(taskId: string, version: number): Promise<void> {
    await Promise.all(this.jobIdsFor(taskId, version).map((id) => this.timers.cancel(id)));
  }

  /** Jobs the task should have right now: pending levels while running, the pause alert while paused. */
  async expectedJobs(
    task: Task,
  ): Promise<{ name: TimerJobName; id: string; due: Date; payload: Record<string, unknown> }[]> {
    const out: { name: TimerJobName; id: string; due: Date; payload: Record<string, unknown> }[] =
      [];
    if (task.status === 'PAUSED' && task.pausedAt) {
      const limit = await this.settings.get('tasks.pauseAlertMin', { branchId: task.branchId });
      out.push({
        name: 'task-pause-due',
        id: taskJobIds.pause(task.id, task.timerVersion),
        due: new Date(task.pausedAt.getTime() + limit * 60_000),
        payload: { taskId: task.id, timerVersion: task.timerVersion },
      });
      return out;
    }
    if (!RUNNING_TASK.includes(task.status)) return out;
    const fired = new Set(
      (
        await this.prisma.taskEscalation.findMany({
          where: { taskId: task.id },
          select: { level: true },
        })
      ).map((e) => e.level),
    );
    const policy = task.policy as unknown as TaskPolicy;
    for (const l of pendingLevels(policy, {
      escalationLevel: task.escalationLevel,
      acknowledged: task.status === 'ACKNOWLEDGED' || !!task.acknowledgedAt,
      fired,
    })) {
      out.push({
        name: jobNameOf(l.level),
        id: taskJobIds.level(task.id, l.level, task.timerVersion),
        due: new Date(l.fireAt),
        payload: { taskId: task.id, level: l.level, timerVersion: task.timerVersion },
      });
    }
    return out;
  }

  /** Adds the jobs the task needs (idempotent: same id = same job). Returns how many were (re)added. */
  async schedule(task: Task): Promise<number> {
    let added = 0;
    for (const j of await this.expectedJobs(task)) {
      if (await this.timers.schedule(j.name, j.payload, j.id, j.due)) added++;
    }
    return added;
  }

  /** Startup / periodic repair: adds the jobs that are missing from Redis (never duplicates existing ones). */
  async repair(task: Task): Promise<number> {
    let added = 0;
    for (const j of await this.expectedJobs(task)) {
      try {
        const existing = await this.timers.getJob(j.id);
        if (existing) continue;
      } catch (e) {
        this.logger.warn(`repair lookup ${j.id} failed: ${String(e)}`);
        continue;
      }
      if (await this.timers.schedule(j.name, j.payload, j.id, j.due)) added++;
    }
    return added;
  }
}
