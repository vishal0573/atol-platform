import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AppException } from '../../common/exceptions/app.exception';
import {
  EscalationBoardQueryDto,
  EscalationListQueryDto,
  SlaReportQueryDto,
} from '../tasks/dto/tasks.dto';
import { ACTIVE_TASK } from '../tasks/domain/task.machine';

/** Management views (M07 US-M07-10/11): fired escalations and the per-branch / per-zone board, all inside the caller scope. */
@Injectable()
export class EscalationQuery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  async list(q: EscalationListQueryDto, user: AuthUser) {
    const taskScope = await this.scope.fragment(user, 'Task');
    const task: Prisma.TaskWhereInput = {
      ...(q.branchId ? { branchId: q.branchId } : {}),
      ...(q.zoneId ? { branch: { zoneId: q.zoneId } } : {}),
    };
    const where: Prisma.TaskEscalationWhereInput = {
      ...(q.level !== undefined ? { level: q.level } : {}),
      ...(q.targetEmployeeId ? { targetEmployeeId: q.targetEmployeeId } : {}),
      ...(q.toMe
        ? { targetEmployeeId: user.employeeId ?? '00000000-0000-0000-0000-000000000000' }
        : {}),
      ...(q.from || q.to
        ? {
            firedAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lt: new Date(q.to) } : {}),
            },
          }
        : {}),
      task: taskScope ? { AND: [task, taskScope as Prisma.TaskWhereInput] } : task,
    };
    const { skip, take } = toSkipTake(q);
    const [total, rows] = await Promise.all([
      this.prisma.taskEscalation.count({ where }),
      this.prisma.taskEscalation.findMany({
        where,
        orderBy: [{ firedAt: 'desc' }, { id: 'asc' }],
        skip,
        take,
        include: {
          targetEmployee: { select: { id: true, name: true } },
          acknowledgedBy: { select: { id: true, name: true } },
          task: {
            select: {
              id: true,
              type: true,
              status: true,
              branchId: true,
              placementId: true,
              enquiryId: true,
              escalationLevel: true,
              overdue: true,
              dueAt: true,
              branch: { select: { id: true, name: true, zoneId: true } },
            },
          },
        },
      }),
    ]);
    return toPage(rows, total, q);
  }

  /** Counts per branch (or zone): open, overdue, escalated, red (level 2+), critical (level 4). */
  async board(q: EscalationBoardQueryDto, user: AuthUser) {
    const where = await this.scope.scoped<Prisma.TaskWhereInput>(user, 'Task', {
      status: { in: [...ACTIVE_TASK] },
    });
    const tasks = await this.prisma.task.findMany({
      where,
      select: {
        branchId: true,
        escalationLevel: true,
        overdue: true,
        dueAt: true,
        status: true,
        reassignFlaggedAt: true,
        branch: {
          select: {
            id: true,
            name: true,
            zoneId: true,
            zone: { select: { id: true, name: true } },
          },
        },
      },
    });
    const now = Date.now();
    const byZone = q.groupBy === 'zone';
    const groups = new Map<
      string,
      Record<string, unknown> & {
        open: number;
        overdue: number;
        escalated: number;
        red: number;
        critical: number;
        needsReassignment: number;
        maxLevel: number;
      }
    >();
    for (const t of tasks) {
      const key = byZone ? t.branch.zone.id : t.branch.id;
      const g = groups.get(key) ?? {
        id: key,
        name: byZone ? t.branch.zone.name : t.branch.name,
        ...(byZone ? {} : { zoneId: t.branch.zoneId }),
        open: 0,
        overdue: 0,
        escalated: 0,
        red: 0,
        critical: 0,
        needsReassignment: 0,
        maxLevel: 0,
      };
      g.open++;
      if (t.overdue || (t.status !== 'PAUSED' && t.dueAt.getTime() <= now)) g.overdue++;
      if (t.escalationLevel >= 1) g.escalated++;
      if (t.escalationLevel >= 2) g.red++;
      if (t.escalationLevel >= 4) g.critical++;
      if (t.reassignFlaggedAt) g.needsReassignment++;
      g.maxLevel = Math.max(g.maxLevel, t.escalationLevel);
      groups.set(key, g);
    }
    const data = [...groups.values()]
      .map((g) => ({ ...g, red: g.red > 0 }) as unknown as Record<string, unknown>)
      .sort(
        (a, b) =>
          Number(b['maxLevel']) - Number(a['maxLevel']) ||
          Number(b['overdue']) - Number(a['overdue']),
      );
    return { groupBy: byZone ? 'zone' : 'branch', data };
  }

  /**
   * SLA breach report (US-M07-11, `tasks.sla_report`): fired non-manual escalations of level 1..4 in the period, counted
   * per branch and level with the average delay, plus the latest breaches as links to their records. A breach is the
   * ladder firing, not a person pressing "need help". Delay = the time from the task's due moment to its completion
   * (or now), minus the time the clock was paused (paused time is never breach time, AC 3). An own-only caller
   * (data scope below company and no `tasks.reassign`: Ops, Marketing, doc 03 "S") sees tasks assigned to them only.
   */
  async slaReport(q: SlaReportQueryDto, user: AuthUser, itemsMax = 50) {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 86_400_000);
    if (from > to || to.getTime() - from.getTime() > 366 * 86_400_000)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'from', code: 'INVALID_DATE_RANGE' }],
      });
    const ownOnly = !user.scope.company && !user.permissions.has('tasks.reassign');
    const me = user.employeeId ?? '00000000-0000-0000-0000-000000000000';
    const taskScope = await this.scope.fragment(user, 'Task');
    const task: Prisma.TaskWhereInput = {
      ...(q.branchId ? { branchId: q.branchId } : {}),
      ...(q.zoneId ? { branch: { zoneId: q.zoneId } } : {}),
      ...(ownOnly ? { OR: [{ assigneeId: me }, { backupId: me }] } : {}),
    };
    const rows = await this.prisma.taskEscalation.findMany({
      where: {
        reason: { not: 'MANUAL' },
        level: q.level ? q.level : { gte: 1 },
        firedAt: { gte: from, lt: to },
        task: taskScope ? { AND: [task, taskScope as Prisma.TaskWhereInput] } : task,
      },
      orderBy: [{ firedAt: 'desc' }, { id: 'asc' }],
      take: 20_000,
      select: {
        id: true,
        level: true,
        reason: true,
        firedAt: true,
        task: {
          select: {
            id: true,
            type: true,
            branchId: true,
            enquiryId: true,
            placementId: true,
            dueAt: true,
            completedAt: true,
            pausedTotalSec: true,
            branch: { select: { name: true, zoneId: true } },
          },
        },
      },
    });
    const now = Date.now();
    const delayMin = (t: (typeof rows)[number]['task']) =>
      Math.max(
        0,
        Math.round(
          ((t.completedAt?.getTime() ?? now) - t.dueAt.getTime() - t.pausedTotalSec * 1000) /
            60_000,
        ),
      );
    const groups = new Map<
      string,
      {
        branchId: string;
        branchName: string;
        zoneId: string;
        level: number;
        count: number;
        delaySum: number;
        pausedSec: number;
      }
    >();
    for (const r of rows) {
      const key = `${r.task.branchId}:${r.level}`;
      const g = groups.get(key) ?? {
        branchId: r.task.branchId,
        branchName: r.task.branch.name,
        zoneId: r.task.branch.zoneId,
        level: r.level,
        count: 0,
        delaySum: 0,
        pausedSec: 0,
      };
      g.count++;
      g.delaySum += delayMin(r.task);
      g.pausedSec += r.task.pausedTotalSec;
      groups.set(key, g);
    }
    const data = [...groups.values()]
      .map(({ delaySum, pausedSec, ...g }) => ({
        ...g,
        avgDelayMin: Math.round(delaySum / g.count),
        pausedMin: Math.round(pausedSec / 60),
      }))
      .sort(
        (a, b) =>
          b.level - a.level || b.count - a.count || a.branchName.localeCompare(b.branchName),
      );
    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      scope: ownOnly ? 'OWN' : 'SCOPE',
      totals: { count: rows.length, branches: new Set(rows.map((r) => r.task.branchId)).size },
      data,
      items: rows.slice(0, itemsMax).map((r) => ({
        escalationId: r.id,
        level: r.level,
        reason: r.reason,
        firedAt: r.firedAt.toISOString(),
        taskId: r.task.id,
        taskType: r.task.type,
        branchId: r.task.branchId,
        enquiryId: r.task.enquiryId,
        placementId: r.task.placementId,
        delayMin: delayMin(r.task),
      })),
    };
  }
}
