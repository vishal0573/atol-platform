import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { EscalationBoardQueryDto, EscalationListQueryDto } from '../tasks/dto/tasks.dto';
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
        maxLevel: 0,
      };
      g.open++;
      if (t.overdue || (t.status !== 'PAUSED' && t.dueAt.getTime() <= now)) g.overdue++;
      if (t.escalationLevel >= 1) g.escalated++;
      if (t.escalationLevel >= 2) g.red++;
      if (t.escalationLevel >= 4) g.critical++;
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
}
