import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Task, TaskStatus, TaskType } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { BranchCalendar, workingMinutesBetween } from '../org/domain/working-hours';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { TaskLog } from '../escalation/task-log.service';
import { TaskNotifier } from '../escalation/task-notifier.service';
import { TaskTimers } from '../escalation/task-timers.service';
import { RequirementClock } from '../requirements/requirement-clock.service';
import { TaskAssignment } from './assignment.service';
import { selectProfile, type LadderConfig } from '@atol/shared';
import { ackDueOf, buildConfiguredLadder, buildLadder, TaskPolicy } from './domain/ladder';
import { ACTIVE_TASK, RUNNING_TASK, TASK_MACHINE } from './domain/task.machine';
import { TaskListQueryDto } from './dto/tasks.dto';
import { LIST_CAP } from '../../common/dto/query-caps';

/** Branch tasks created concurrently per batch when a requirement is posted. */
const BRANCH_BATCH = 5;

/** Everything the posting flow tells us about a requirement that was just posted. */
export interface PostedRequirement {
  kind: 'PLACEMENT' | 'ENQUIRY';
  id: string;
  number: string;
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  /** Owning branch (used when no BRANCH recipient row exists). */
  branchId: string;
  /** Quote deadline (placement or enquiry): the critical level fires then. */
  dueAt: Date;
  timerKind: 'placement' | 'enquiry' | 'enquiryLarge';
  createdBy?: string;
}

export const TASK_INCLUDE = {
  branch: { select: { id: true, name: true, zoneId: true } },
  assignee: { select: { id: true, name: true, mobile: true } },
  backup: { select: { id: true, name: true } },
  acknowledgedBy: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;
export type TaskRow = Prisma.TaskGetPayload<{ include: typeof TASK_INCLUDE }>;

const csv = <T extends string>(v: string | undefined, allowed: readonly T[]): T[] | undefined => {
  if (!v) return undefined;
  const out = v
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is T => (allowed as readonly string[]).includes(s));
  return out.length ? out : undefined;
};
const STATUSES: readonly TaskStatus[] = [
  'OPEN',
  'ACKNOWLEDGED',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
];
const TYPES: readonly TaskType[] = [
  'BRANCH_ACK',
  'QUOTE_COLLECTION',
  'RATE_TO_CLIENT',
  'PLACEMENT_CONFIRM',
  'EMAIL_REPLY',
  'WA_REPLY',
  'PROMISE_FOLLOWUP',
  'APPROVAL',
  'GENERAL',
];

/**
 * Tasks (M07): one BRANCH_ACK task per recipient branch when a placement / enquiry is posted (assignee + backup),
 * and the scoped query endpoints. State changes live in `TaskActions`; the clocks live in `escalation/` (BullMQ
 * delayed jobs). This service decides WHEN the ladder should fire (branch working hours and holidays) and keeps
 * the task history.
 */
@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly clock: RequirementClock,
    private readonly calendars: WorkingCalendarService,
    private readonly settings: SettingsService,
    private readonly assignment: TaskAssignment,
    private readonly timers: TaskTimers,
    private readonly notifier: TaskNotifier,
    private readonly log: TaskLog,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ creation (hook from posting)

  /**
   * Called after a placement / enquiry is posted: one task per recipient branch, each with an executive and a backup.
   * Idempotent (a branch that already has a task for the requirement is skipped) and never throws into the posting.
   */
  async onRequirementPosted(r: PostedRequirement): Promise<Task[]> {
    try {
      const where = r.kind === 'PLACEMENT' ? { placementId: r.id } : { enquiryId: r.id };
      const rows = await this.prisma.requirementRecipient.findMany({
        where: { ...where, kind: 'BRANCH', deliveryStatus: { not: 'SUPPRESSED' } },
        select: { branchId: true },
      });
      const branchIds = [
        ...new Set([...(rows.map((x) => x.branchId).filter(Boolean) as string[]), r.branchId]),
      ];
      // one query for the branches that already have a live task (idempotent re-post), then the rest in small
      // concurrent batches: each branch still gets its own transaction (task, history and audit rows), timer jobs
      // (deterministic job ids) and notifications, but the per-branch round trips overlap instead of queueing
      const link = r.kind === 'PLACEMENT' ? { placementId: r.id } : { enquiryId: r.id };
      const live = await this.prisma.task.findMany({
        where: {
          ...link,
          branchId: { in: branchIds },
          type: 'BRANCH_ACK',
          status: { in: [...ACTIVE_TASK] },
        },
        select: { branchId: true },
      });
      const have = new Set(live.map((t) => t.branchId));
      const todo = branchIds.filter((b) => !have.has(b));
      const created: Task[] = [];
      for (let i = 0; i < todo.length; i += BRANCH_BATCH) {
        const settled = await Promise.allSettled(
          todo.slice(i, i + BRANCH_BATCH).map((b) => this.createBranchTask(r, b)),
        );
        for (const s of settled) {
          if (s.status === 'fulfilled') {
            if (s.value) created.push(s.value);
          } else {
            this.logger.error(`branch task failed for ${r.kind} ${r.id}: ${String(s.reason)}`);
          }
        }
      }
      return created;
    } catch (e) {
      this.logger.error(`could not create tasks for ${r.kind} ${r.id}: ${String(e)}`);
      return [];
    }
  }

  /**
   * One BRANCH_ACK task for a branch. `owner` forces the people (reassignment to another branch); otherwise the
   * branch assignment rule picks them. Returns null when the branch already has a live task for the requirement.
   */
  async createBranchTask(
    r: PostedRequirement,
    branchId: string,
    owner?: { assigneeId: string; backupId: string | null },
  ): Promise<Task | null> {
    const link = r.kind === 'PLACEMENT' ? { placementId: r.id } : { enquiryId: r.id };
    const existing = await this.prisma.task.findFirst({
      where: { ...link, branchId, type: 'BRANCH_ACK', status: { in: [...ACTIVE_TASK] } },
      select: { id: true },
    });
    if (existing) return null;

    const now = new Date();
    const timer = await this.clock.timer(r.timerKind, r.priority, branchId);

    const pick = owner
      ? { assigneeId: owner.assigneeId, backupId: owner.backupId, warnings: [] as string[] }
      : await this.assignment.pick(branchId, now);
    if (pick.warnings.length) await this.warnAssignment(branchId, r, pick.warnings);
    if (!pick.assigneeId) return null;

    const policy = await this.ladderFor(r, branchId, pick.assigneeId, timer, now);
    const ackDueAt = ackDueOf(policy);
    const dueAt = r.dueAt.getTime() > ackDueAt.getTime() ? r.dueAt : ackDueAt;

    const task = await this.prisma.$transaction(async (tx) => {
      const t = await tx.task.create({
        data: {
          type: 'BRANCH_ACK',
          ...link,
          assigneeId: pick.assigneeId as string,
          backupId: pick.backupId,
          branchId,
          priority: r.priority,
          ackDueAt,
          dueAt,
          policy: policy as unknown as Prisma.InputJsonValue,
          createdBy: r.createdBy,
        },
      });
      await this.log.event(tx, t.id, 'CREATED', r.createdBy ?? null, {
        assigneeId: t.assigneeId,
        backupId: t.backupId,
        warnings: pick.warnings,
      });
      await this.log.record(tx, {
        taskId: t.id,
        branchId,
        action: 'create',
        to: 'OPEN',
        data: { kind: r.kind, number: r.number, assigneeId: t.assigneeId, backupId: t.backupId },
        system: !r.createdBy,
        kind: 'CREATE',
      });
      return t;
    });
    await this.timers.schedule(task);
    const people = [task.assigneeId, ...(task.backupId ? [task.backupId] : [])];
    const payload = this.payload(task, r.number, r.kind);
    await this.notifier.push(people, 'task_assigned', `task:${task.id}:assigned`, payload, {
      type: 'Task',
      id: task.id,
    });
    await this.notifier.inApp(people, {
      type: 'task.assigned',
      titleKey: 'notif.task.assigned.title',
      bodyKey: 'notif.task.assigned.body',
      params: { reqNo: r.number ?? '' },
      severity: 'INFO',
      entityType: 'Task',
      entityId: task.id,
      deepLink: `/tasks/${task.id}`,
      dedupeKey: `task:${task.id}:assigned`,
    });
    await this.notifier.hint(people, branchId, 'task.created', payload);
    return task;
  }

  /**
   * The ladder a new task starts with. Until an administrator saves a ladder (M16 US-M16-05) the built-in rule applies
   * (acknowledgement time, then `timers.escalation.placementStepMin` steps; its default is the seed ladder). A saved
   * ladder is copied into the task, with its version, and never re-read for that task (D-88).
   */
  private async ladderFor(
    r: PostedRequirement,
    branchId: string,
    assigneeId: string,
    timer: { ackMin: number; respectWorkingHours: boolean },
    now: Date,
  ): Promise<TaskPolicy> {
    const kind = r.kind === 'PLACEMENT' ? 'placement' : 'enquiry';
    const cfg = await this.settings.resolve('escalation.ladder');
    if (cfg.source === 'DEFAULT') {
      const calendar = await this.clock.calendar(branchId, timer.respectWorkingHours);
      const stepMin = await this.settings.get('timers.escalation.placementStepMin', { branchId });
      return buildLadder({
        kind,
        createdAt: now,
        ackMin: timer.ackMin,
        stepMin,
        dueAt: r.dueAt,
        calendar,
      });
    }
    const config = cfg.value as LadderConfig;
    const working =
      config.timeBasis === 'AUTO' ? timer.respectWorkingHours : config.timeBasis === 'WORKING';
    const vertical = await this.prisma.employee.findUnique({
      where: { id: assigneeId },
      select: { vertical: { select: { code: true } } },
    });
    return buildConfiguredLadder({
      kind,
      createdAt: now,
      ackMin: timer.ackMin,
      dueAt: r.dueAt,
      calendar: await this.clock.calendar(branchId, working),
      profile: selectProfile(config, vertical?.vertical.code, r.priority),
      version: config.version,
    });
  }

  /** Configuration warning for the administrator (US-M07-01 AC2): audited and logged. */
  private async warnAssignment(branchId: string, r: PostedRequirement, warnings: string[]) {
    this.logger.warn(`branch ${branchId}: ${warnings.join(', ')} for ${r.kind} ${r.number}`);
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Branch',
      entityId: branchId,
      branchId,
      actorRole: 'SYSTEM',
      after: { action: 'task_config_warning', warnings, requirement: r.number },
    });
  }

  payload(
    t: Pick<Task, 'id' | 'branchId' | 'dueAt' | 'ackDueAt'>,
    number: string | null,
    kind: string | null,
  ) {
    return {
      taskId: t.id,
      reqNo: number,
      kind,
      branchId: t.branchId,
      dueAt: t.dueAt.toISOString(),
      ackDueAt: t.ackDueAt?.toISOString() ?? null,
    };
  }

  // ------------------------------------------------------------------ reads

  /** By-id load inside the caller's data scope (outside = 404). */
  load(user: AuthUser, id: string): Promise<TaskRow> {
    return this.scope.requireVisible(
      user,
      'Task',
      (where) =>
        this.prisma.task.findFirst({ where, include: TASK_INCLUDE }) as Promise<TaskRow | null>,
      { id },
    );
  }

  /** The assignee and backup own a task; BM and above (tasks.reassign) manage it. */
  isOwner(user: AuthUser, t: Pick<Task, 'assigneeId' | 'backupId'>): boolean {
    return (
      !!user.employeeId && (t.assigneeId === user.employeeId || t.backupId === user.employeeId)
    );
  }

  isManager(user: AuthUser): boolean {
    return user.permissions.has('tasks.reassign');
  }

  /** The actions the caller may take on a task right now (drives the buttons on web / mobile). */
  actions(user: AuthUser, t: Task): Record<string, boolean> {
    const mayAct =
      (this.isOwner(user, t) || this.isManager(user)) && user.permissions.has('tasks.ack');
    const mayPause =
      (this.isOwner(user, t) || this.isManager(user)) && user.permissions.has('tasks.pause');
    return {
      acknowledge: mayAct && TASK_MACHINE.can(t.status, 'acknowledge'),
      pause: mayPause && TASK_MACHINE.can(t.status, 'pause'),
      resume: mayPause && TASK_MACHINE.can(t.status, 'resume'),
      complete: mayAct && TASK_MACHINE.can(t.status, 'complete'),
      reassign: this.isManager(user) && ACTIVE_TASK.includes(t.status),
      escalate:
        user.permissions.has('tasks.escalate') &&
        RUNNING_TASK.includes(t.status) &&
        t.escalationLevel < 4,
    };
  }

  /** Seconds left to the next deadline, counted in working time when the task runs on the branch calendar (negative = late). */
  private async remaining(t: Task, now: Date, cache: Map<string, BranchCalendar>) {
    if (!RUNNING_TASK.includes(t.status)) return { remainingSec: null, ackRemainingSec: null };
    const policy = t.policy as unknown as TaskPolicy;
    const secs = async (to: Date | null) => {
      if (!to) return null;
      if (policy.clock === 'WALL') return Math.round((to.getTime() - now.getTime()) / 1000);
      let cal = cache.get(t.branchId);
      if (!cal) {
        cal = await this.calendars.forBranch(t.branchId);
        cache.set(t.branchId, cal);
      }
      const mins = workingMinutesBetween(cal, now, to);
      return Math.round((to >= now ? mins : -mins) * 60);
    };
    return {
      remainingSec: await secs(t.dueAt),
      ackRemainingSec: t.acknowledgedAt ? null : await secs(t.ackDueAt),
    };
  }

  async present(user: AuthUser, tasks: TaskRow[]) {
    const now = new Date();
    const cache = new Map<string, BranchCalendar>();
    const placementIds = tasks.flatMap((t) => (t.placementId ? [t.placementId] : []));
    const enquiryIds = tasks.flatMap((t) => (t.enquiryId ? [t.enquiryId] : []));
    const [placements, enquiries] = await Promise.all([
      placementIds.length
        ? this.prisma.placement.findMany({
            where: { id: { in: placementIds } },
            select: { id: true, number: true },
          })
        : [],
      enquiryIds.length
        ? this.prisma.enquiry.findMany({
            where: { id: { in: enquiryIds } },
            select: { id: true, number: true },
          })
        : [],
    ]);
    const numbers = new Map<string, string>(
      [...placements, ...enquiries].map((p) => [p.id, p.number]),
    );
    const out = [];
    for (const t of tasks) {
      const { policy: _policy, ...rest } = t;
      const requirement = t.placementId
        ? { kind: 'PLACEMENT', id: t.placementId, number: numbers.get(t.placementId) ?? null }
        : t.enquiryId
          ? { kind: 'ENQUIRY', id: t.enquiryId, number: numbers.get(t.enquiryId) ?? null }
          : null;
      out.push({
        ...rest,
        requirement,
        overdue: t.overdue || (RUNNING_TASK.includes(t.status) && t.dueAt <= now),
        ...(await this.remaining(t, now, cache)),
        actions: this.actions(user, t),
      });
    }
    return out;
  }

  async list(q: TaskListQueryDto, user: AuthUser) {
    const and: Prisma.TaskWhereInput[] = [];
    const me = user.employeeId;
    if (q.mine) and.push(me ? { OR: [{ assigneeId: me }, { backupId: me }] } : { id: { in: [] } });
    if (q.team) {
      const ids = me ? await this.scope.teamEmployeeIds(me) : [];
      and.push({ assigneeId: { in: ids } });
    }
    const status = csv(q.status, STATUSES);
    if (status) and.push({ status: { in: status } });
    const type = csv(q.type, TYPES);
    if (type) and.push({ type: { in: type } });
    if (q.branchId) and.push({ branchId: q.branchId });
    if (q.assigneeId) and.push({ assigneeId: q.assigneeId });
    if (q.placementId) and.push({ placementId: q.placementId });
    if (q.enquiryId) and.push({ enquiryId: q.enquiryId });
    if (q.minLevel !== undefined) and.push({ escalationLevel: { gte: q.minLevel } });
    if (q.flagged) and.push({ reassignFlaggedAt: { not: null } });
    if (q.overdue) {
      and.push({
        OR: [{ overdue: true }, { status: { in: [...RUNNING_TASK] }, dueAt: { lte: new Date() } }],
      });
    }
    const where = await this.scope.scoped<Prisma.TaskWhereInput>(
      user,
      'Task',
      and.length ? { AND: and } : {},
    );
    const { skip, take } = toSkipTake(q);
    const [total, items] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({
        where,
        include: TASK_INCLUDE,
        orderBy: [
          { overdue: 'desc' },
          { escalationLevel: 'desc' },
          { dueAt: 'asc' },
          { id: 'asc' },
        ],
        skip,
        take,
      }),
    ]);
    return toPage(await this.present(user, items), total, q);
  }

  async get(id: string, user: AuthUser) {
    const t = await this.load(user, id);
    const [view] = await this.present(user, [t]);
    const [escalations, events] = await Promise.all([
      this.prisma.taskEscalation.findMany({
        take: LIST_CAP,
        where: { taskId: id },
        orderBy: { level: 'asc' },
        include: {
          targetEmployee: { select: { id: true, name: true } },
          acknowledgedBy: { select: { id: true, name: true } },
        },
      }),
      this.prisma.taskEvent.findMany({
        take: LIST_CAP,
        where: { taskId: id },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const actorIds = [...new Set(events.flatMap((e) => (e.actorId ? [e.actorId] : [])))];
    const actors = actorIds.length
      ? await this.prisma.employee.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(actors.map((a) => [a.id, a.name]));
    return {
      ...view,
      policy: t.policy,
      escalations,
      events: events.map((e) => ({
        ...e,
        actorName: e.actorId ? (names.get(e.actorId) ?? null) : null,
      })),
    };
  }
}
