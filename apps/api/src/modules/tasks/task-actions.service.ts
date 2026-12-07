import { Injectable } from '@nestjs/common';
import { Prisma, Task, TaskStatus } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { EscalationService } from '../escalation/escalation.service';
import { loadRequirementInfo } from '../escalation/requirement-info';
import { TaskLog } from '../escalation/task-log.service';
import { TaskNotifier } from '../escalation/task-notifier.service';
import { TaskTimers } from '../escalation/task-timers.service';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { fieldError, requireReason } from '../requirements/guards';
import { ackDueOf, shiftPolicy, TaskPolicy } from './domain/ladder';
import { ACTIVE_TASK, RUNNING_TASK, TASK_MACHINE } from './domain/task.machine';
import { CompleteTaskDto, EscalateTaskDto, PauseTaskDto, ReassignTaskDto } from './dto/tasks.dto';
import { PostedRequirement, TasksService } from './tasks.service';

/**
 * Task state changes (M07 US-02, 05, 06, 07): acknowledge, complete, pause / resume, reassign, manual escalation.
 * Every change runs in one transaction with a task event (history) and an audit row, bumps `timerVersion` when the
 * clocks change and then re-arms the BullMQ jobs of the new version (old ones are removed; stragglers exit as stale).
 */
@Injectable()
export class TaskActions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly tasks: TasksService,
    private readonly timers: TaskTimers,
    private readonly escalation: EscalationService,
    private readonly notifier: TaskNotifier,
    private readonly log: TaskLog,
    private readonly calendars: WorkingCalendarService,
    private readonly settings: SettingsService,
  ) {}

  private actor(user: AuthUser): string {
    return user.employeeId ?? user.id;
  }

  private assertMayAct(user: AuthUser, t: Task, who: 'owner-or-manager' | 'manager'): void {
    const ok =
      who === 'manager'
        ? this.tasks.isManager(user)
        : this.tasks.isOwner(user, t) || this.tasks.isManager(user);
    if (!ok) throw new AppException('FORBIDDEN');
  }

  private badState(t: Task, action: string): AppException {
    return new AppException('INVALID_STATE_TRANSITION', { entity: 'Task', from: t.status, action });
  }

  /** Removes the jobs of the old version and schedules what the task needs now. */
  private async rearm(oldVersion: number, taskId: string): Promise<Task> {
    await this.timers.cancelVersion(taskId, oldVersion);
    const t = await this.prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    await this.timers.schedule(t);
    return t;
  }

  private hint(t: Task, event: string, extra: Record<string, unknown> = {}) {
    return this.notifier.hint(
      [t.assigneeId, ...(t.backupId ? [t.backupId] : [])],
      t.branchId,
      event,
      { taskId: t.id, status: t.status, escalationLevel: t.escalationLevel, ...extra },
    );
  }

  async acknowledge(id: string, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    this.assertMayAct(user, t, 'owner-or-manager');
    if (t.status === 'ACKNOWLEDGED') throw new AppException('ALREADY_ACKNOWLEDGED');
    const to = TASK_MACHINE.next(t.status, 'acknowledge');
    const now = new Date();
    const employeeId = user.employeeId ?? null;
    const changed = await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id, status: t.status, timerVersion: t.timerVersion },
        data: {
          status: to,
          acknowledgedAt: now,
          acknowledgedById: employeeId,
          timerVersion: { increment: 1 },
        },
      });
      if (!r.count) return false;
      // a late acknowledgement does not undo an escalation; the notified people see who acknowledged and when
      await tx.taskEscalation.updateMany({
        where: { taskId: id, acknowledgedAt: null },
        data: { acknowledgedAt: now, acknowledgedById: employeeId },
      });
      await this.log.event(tx, id, 'ACKNOWLEDGED', this.actor(user), { level: t.escalationLevel });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'acknowledge',
        from: t.status,
        to,
      });
      return true;
    });
    if (!changed) throw new AppException('ALREADY_ACKNOWLEDGED');
    await this.hint(await this.rearm(t.timerVersion, id), 'task.updated', {
      action: 'acknowledge',
    });
    return this.tasks.get(id, user);
  }

  async complete(id: string, dto: CompleteTaskDto, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    this.assertMayAct(user, t, 'owner-or-manager');
    const to = TASK_MACHINE.next(t.status, 'complete');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id, status: t.status },
        data: {
          status: to,
          completedAt: now,
          timerVersion: { increment: 1 },
          // finishing the work without acknowledging counts as acknowledged by the person who did it
          ...(t.acknowledgedAt
            ? {}
            : { acknowledgedAt: now, acknowledgedById: user.employeeId ?? null }),
        },
      });
      if (!r.count) throw this.badState(t, 'complete');
      await this.log.event(tx, id, 'COMPLETED', this.actor(user), { note: dto.note });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'complete',
        from: t.status,
        to,
        reason: dto.note,
      });
    });
    await this.timers.cancelVersion(id, t.timerVersion);
    await this.hint({ ...t, status: to }, 'task.updated', { action: 'complete' });
    return this.tasks.get(id, user);
  }

  async pause(id: string, dto: PauseTaskDto, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    this.assertMayAct(user, t, 'owner-or-manager');
    const to = TASK_MACHINE.next(t.status, 'pause');
    const reason = await requireReason(this.prisma, dto.reasonCodeId, ['PAUSE']);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id, status: t.status, timerVersion: t.timerVersion },
        data: {
          status: to,
          pausedAt: now,
          pauseReasonId: reason.id,
          timerVersion: { increment: 1 },
        },
      });
      if (!r.count) throw this.badState(t, 'pause');
      await this.log.event(tx, id, 'PAUSED', this.actor(user), {
        reason: reason.code,
        note: dto.note,
      });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'pause',
        from: t.status,
        to,
        reason: dto.note ?? reason.code,
      });
    });
    await this.hint(await this.rearm(t.timerVersion, id), 'task.updated', { action: 'pause' });
    return this.tasks.get(id, user);
  }

  async resume(id: string, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    this.assertMayAct(user, t, 'owner-or-manager');
    const to: TaskStatus = t.acknowledgedAt ? 'ACKNOWLEDGED' : 'OPEN';
    TASK_MACHINE.next(t.status, 'resume', to);
    if (!t.pausedAt) throw this.badState(t, 'resume');
    const now = new Date();
    const policy = t.policy as unknown as TaskPolicy;
    const calendar = policy.clock === 'WORKING' ? await this.calendars.forBranch(t.branchId) : null;
    const fired = new Set(
      (
        await this.prisma.taskEscalation.findMany({
          where: { taskId: id },
          select: { level: true },
        })
      ).map((e) => e.level),
    );
    const shifted = shiftPolicy(policy, calendar, t.pausedAt, now, fired);
    const last = shifted.levels[shifted.levels.length - 1];
    const newDue = last ? new Date(last.fireAt) : t.dueAt;
    const pausedSec = Math.max(0, Math.round((now.getTime() - t.pausedAt.getTime()) / 1000));
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id, status: 'PAUSED', timerVersion: t.timerVersion },
        data: {
          status: to,
          pausedAt: null,
          pauseReasonId: null,
          pausedTotalSec: { increment: pausedSec },
          policy: shifted as unknown as Prisma.InputJsonValue,
          ackDueAt: ackDueOf(shifted),
          dueAt: newDue.getTime() > t.dueAt.getTime() ? newDue : t.dueAt,
          timerVersion: { increment: 1 },
        },
      });
      if (!r.count) throw this.badState(t, 'resume');
      await this.log.event(tx, id, 'RESUMED', this.actor(user), { pausedSec });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'resume',
        from: 'PAUSED',
        to,
        data: { pausedSec },
      });
    });
    await this.hint(await this.rearm(t.timerVersion, id), 'task.updated', { action: 'resume' });
    return this.tasks.get(id, user);
  }

  private async activeEmployee(id: string, field: string) {
    const e = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null, isActive: true, status: { in: ['ACTIVE', 'ON_LEAVE'] } },
      select: { id: true, homeBranchId: true },
    });
    if (!e) throw fieldError(field, 'REF_NOT_FOUND');
    return e;
  }

  private async requirementOf(t: Task): Promise<PostedRequirement | null> {
    const policy = t.policy as unknown as TaskPolicy;
    if (t.placementId) {
      const p = await this.prisma.placement.findUnique({
        where: { id: t.placementId },
        select: { number: true, priority: true, branchId: true },
      });
      return p
        ? {
            kind: 'PLACEMENT',
            id: t.placementId,
            number: p.number,
            priority: p.priority,
            branchId: p.branchId,
            dueAt: t.dueAt,
            timerKind: 'placement',
          }
        : null;
    }
    if (t.enquiryId) {
      const e = await this.prisma.enquiry.findUnique({
        where: { id: t.enquiryId },
        select: { number: true, priority: true, branchId: true },
      });
      return e
        ? {
            kind: 'ENQUIRY',
            id: t.enquiryId,
            number: e.number,
            priority: e.priority,
            branchId: e.branchId,
            dueAt: t.dueAt,
            timerKind: policy.ackMin >= 240 ? 'enquiryLarge' : 'enquiry',
          }
        : null;
    }
    return null;
  }

  /** Reassign (BM and above, inside their scope). Same branch keeps the clock and the level; another branch is a takeover. */
  async reassign(id: string, dto: ReassignTaskDto, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    this.assertMayAct(user, t, 'manager');
    if (!ACTIVE_TASK.includes(t.status)) throw this.badState(t, 'reassign');
    const targetBranchId = dto.branchId ?? t.branchId;
    if (!this.scope.canAccessBranch(user, targetBranchId)) throw new AppException('FORBIDDEN');
    const assignee = await this.activeEmployee(dto.assigneeId, 'assigneeId');
    const backup = dto.backupId ? await this.activeEmployee(dto.backupId, 'backupId') : null;
    if (backup && backup.id === assignee.id) throw fieldError('backupId', 'SAME_VALUE');
    for (const e of [assignee, backup]) {
      if (e?.homeBranchId && !this.scope.canAccessBranch(user, e.homeBranchId))
        throw new AppException('FORBIDDEN');
    }
    const from = { assigneeId: t.assigneeId, backupId: t.backupId, branchId: t.branchId };

    if (targetBranchId !== t.branchId) {
      const req = await this.requirementOf(t);
      await this.escalation.cancelTask(id, `REASSIGNED_TO_BRANCH: ${dto.reason}`, this.actor(user));
      const created = req
        ? await this.tasks.createBranchTask(req, targetBranchId, {
            assigneeId: assignee.id,
            backupId: backup?.id ?? null,
          })
        : null;
      await this.prisma.$transaction((tx) =>
        this.log.event(tx, id, 'REASSIGNED', this.actor(user), {
          from,
          toBranchId: targetBranchId,
          newTaskId: created?.id,
          reason: dto.reason,
        }),
      );
      return this.tasks.get(id, user);
    }

    await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id, timerVersion: t.timerVersion, status: { in: [...ACTIVE_TASK] } },
        data: {
          assigneeId: assignee.id,
          backupId: backup?.id ?? null,
          reassignFlaggedAt: null,
          timerVersion: { increment: 1 },
        },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT');
      const to = { assigneeId: assignee.id, backupId: backup?.id ?? null };
      await this.log.event(tx, id, 'REASSIGNED', this.actor(user), {
        from,
        to,
        reason: dto.reason,
        escalationLevel: t.escalationLevel,
      });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'reassign',
        from: t.status,
        to: t.status,
        reason: dto.reason,
        data: { from, to },
      });
    });
    const fresh = await this.rearm(t.timerVersion, id);
    const info = await loadRequirementInfo(this.prisma, fresh);
    const payload = { ...this.tasks.payload(fresh, info.number, info.kind), reassigned: true };
    const key = `task:${id}:v${fresh.timerVersion}`;
    await this.notifier.push(
      [assignee.id, ...(backup ? [backup.id] : [])],
      'task_assigned',
      `${key}:assigned`,
      payload,
      { type: 'Task', id },
    );
    await this.notifier.push(
      [from.assigneeId, ...(from.backupId ? [from.backupId] : [])].filter(
        (x) => x !== assignee.id && x !== backup?.id,
      ),
      'task_reassigned',
      `${key}:reassigned`,
      payload,
      { type: 'Task', id },
    );
    const newOwners = [assignee.id, ...(backup ? [backup.id] : [])];
    const oldOwners = [from.assigneeId, ...(from.backupId ? [from.backupId] : [])].filter(
      (x) => !newOwners.includes(x),
    );
    const inApp = (ids: string[], part: 'to_you' | 'from_you') =>
      this.notifier.inApp(ids, {
        type: 'task.reassigned',
        titleKey: `notif.task.reassigned_${part}.title`,
        bodyKey: `notif.task.reassigned_${part}.body`,
        params: { reqNo: info.number ?? '' },
        severity: 'INFO',
        entityType: 'Task',
        entityId: fresh.id,
        deepLink: `/tasks/${fresh.id}`,
        dedupeKey: `${key}:reassigned:${part}`,
      });
    await inApp(newOwners, 'to_you');
    await inApp(oldOwners, 'from_you');
    await this.notifier.hint(
      [assignee.id, from.assigneeId, ...(backup ? [backup.id] : [])],
      fresh.branchId,
      'task.reassigned',
      { taskId: id, assigneeId: assignee.id },
    );
    return this.tasks.get(id, user);
  }

  /** Manual escalation / "need help" (US-M07-05): next level or the one asked, reason mandatory, rate limited. */
  async escalate(id: string, dto: EscalateTaskDto, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    if (!RUNNING_TASK.includes(t.status)) throw this.badState(t, 'escalate');
    const limit = await this.settings.get('tasks.manualEscalationsPerHour', {
      branchId: t.branchId,
    });
    const recent = await this.prisma.taskEscalation.count({
      where: { taskId: id, reason: 'MANUAL', firedAt: { gte: new Date(Date.now() - 3_600_000) } },
    });
    if (recent >= limit) throw new AppException('ESCALATION_LIMIT_REACHED', { limit });
    const level = dto.level ?? Math.max(1, t.escalationLevel + 1);
    if (level > 4 || level <= t.escalationLevel)
      throw fieldError('level', 'INVALID_RANGE', { min: t.escalationLevel + 1, max: 4 });
    const res = await this.escalation.fire(id, level, t.timerVersion, {
      manual: { actorId: this.actor(user), reason: dto.reason },
    });
    if (res.status !== 'FIRED' && res.status !== 'NO_TARGET')
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Task',
        from: t.status,
        action: 'escalate',
        result: res.status,
      });
    return { ...(await this.tasks.get(id, user)), fired: res };
  }

  /** Acknowledges an escalation notice (`POST /tasks/{id}/escalations/{level}/acknowledge`). */
  async acknowledgeEscalation(id: string, level: number, user: AuthUser) {
    const t = await this.tasks.load(user, id);
    const esc = await this.prisma.taskEscalation.findUnique({
      where: { taskId_level: { taskId: id, level } },
    });
    if (!esc) throw new AppException('NOT_FOUND');
    const me = user.employeeId ?? '';
    if (esc.targetEmployeeId !== me && !esc.notifiedIds.includes(me) && !this.tasks.isManager(user))
      throw new AppException('FORBIDDEN');
    if (esc.acknowledgedAt) throw new AppException('ALREADY_ACKNOWLEDGED');
    await this.prisma.$transaction(async (tx) => {
      await tx.taskEscalation.update({
        where: { id: esc.id },
        data: { acknowledgedAt: new Date(), acknowledgedById: user.employeeId ?? null },
      });
      await this.log.event(tx, id, 'ESCALATION_ACKNOWLEDGED', this.actor(user), { level });
      await this.log.record(tx, {
        taskId: id,
        branchId: t.branchId,
        action: 'acknowledge_escalation',
        data: { level },
      });
    });
    const info = await loadRequirementInfo(this.prisma, t);
    await this.notifier.inApp(
      [t.assigneeId, ...(t.backupId ? [t.backupId] : []), ...esc.notifiedIds].filter(
        (x) => x !== me,
      ),
      {
        type: 'escalation.acknowledged',
        titleKey: 'notif.escalation.acknowledged.title',
        bodyKey: 'notif.escalation.acknowledged.body',
        params: { reqNo: info.number ?? '', level },
        severity: 'INFO',
        entityType: 'Task',
        entityId: id,
        deepLink: `/tasks/${id}`,
        dedupeKey: `esc:${id}:${level}:acked`,
      },
    );
    return this.tasks.get(id, user);
  }
}
