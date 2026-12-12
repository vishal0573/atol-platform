import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { fragmentToSql } from '../analytics/scope-sql';
import { AppException } from '../../common/exceptions/app.exception';
import {
  EscalationBoardQueryDto,
  EscalationListQueryDto,
  SlaReportQueryDto,
} from '../tasks/dto/tasks.dto';
import { ACTIVE_TASK } from '../tasks/domain/task.machine';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

/** Task columns under their SQL names, so the raw SLA aggregates apply the same data scope as the Prisma queries. */
const TASK_SQL_RULE = { branch: 'branch_id', owner: ['assignee_id', 'backup_id'] };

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
      take: REPORT_ROW_CAP,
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
    // Totals and the per-branch table come from aggregate queries over every fired level in the period, so no row cap can
    // shorten them; only the list of latest breaches below is limited (`itemsMax`).
    const conds: Prisma.Sql[] = [
      Prisma.sql`e.reason::text <> 'MANUAL'`,
      q.level ? Prisma.sql`e.level = ${q.level}` : Prisma.sql`e.level >= 1`,
      Prisma.sql`e.fired_at >= ${from} AND e.fired_at < ${to}`,
      fragmentToSql(await this.scope.fragment(user, TASK_SQL_RULE), 't'),
    ];
    if (q.branchId) conds.push(Prisma.sql`t.branch_id = ${q.branchId}::uuid`);
    if (q.zoneId) conds.push(Prisma.sql`b.zone_id = ${q.zoneId}::uuid`);
    if (ownOnly) conds.push(Prisma.sql`(t.assignee_id = ${me}::uuid OR t.backup_id = ${me}::uuid)`);
    const where = Prisma.join(conds, ' AND ');
    const now = new Date();
    const aggregates = await this.prisma.$queryRaw<
      {
        branch_id: string;
        branch_name: string;
        zone_id: string;
        level: number;
        n: number;
        delay_sum: number;
        paused_sec: number;
      }[]
    >(Prisma.sql`
      SELECT t.branch_id::text AS branch_id, b.name AS branch_name, b.zone_id::text AS zone_id, e.level,
             count(*)::int AS n,
             COALESCE(sum(GREATEST(0, ROUND(((EXTRACT(EPOCH FROM (COALESCE(t.completed_at, ${now}::timestamptz) - t.due_at))
               - t.paused_total_sec) / 60)::numeric))), 0)::float8 AS delay_sum,
             COALESCE(sum(t.paused_total_sec), 0)::float8 AS paused_sec
      FROM task_escalations e
      JOIN tasks t ON t.id = e.task_id
      JOIN branches b ON b.id = t.branch_id
      WHERE ${where}
      GROUP BY t.branch_id, b.name, b.zone_id, e.level`);
    const total = aggregates.reduce((n, g) => n + Number(g.n), 0);
    const items =
      itemsMax > 0 ? await this.latestBreaches(from, to, q, task, taskScope, itemsMax) : [];
    const delayMin = (t: { completedAt: Date | null; dueAt: Date; pausedTotalSec: number }) =>
      Math.max(
        0,
        Math.round(
          ((t.completedAt?.getTime() ?? now.getTime()) -
            t.dueAt.getTime() -
            t.pausedTotalSec * 1000) /
            60_000,
        ),
      );
    const data = aggregates
      .map((g) => ({
        branchId: g.branch_id,
        branchName: g.branch_name,
        zoneId: g.zone_id,
        level: g.level,
        count: Number(g.n),
        avgDelayMin: Math.round(Number(g.delay_sum) / Number(g.n)),
        pausedMin: Math.round(Number(g.paused_sec) / 60),
      }))
      .sort(
        (a, b) =>
          b.level - a.level || b.count - a.count || a.branchName.localeCompare(b.branchName),
      );
    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      scope: ownOnly ? 'OWN' : 'SCOPE',
      totals: { count: total, branches: new Set(aggregates.map((g) => g.branch_id)).size },
      data,
      items: items.map((r) => ({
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

  /** The latest fired levels of the filter, newest first (the screen shows 50; the export asks for the register cap + 1). */
  private latestBreaches(
    from: Date,
    to: Date,
    q: SlaReportQueryDto,
    task: Prisma.TaskWhereInput,
    taskScope: unknown,
    take: number,
  ) {
    return this.prisma.taskEscalation.findMany({
      where: {
        reason: { not: 'MANUAL' },
        level: q.level ? q.level : { gte: 1 },
        firedAt: { gte: from, lt: to },
        task: taskScope ? { AND: [task, taskScope as Prisma.TaskWhereInput] } : task,
      },
      orderBy: [{ firedAt: 'desc' }, { id: 'asc' }],
      take,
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
          },
        },
      },
    });
  }
}
