import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

const OPEN_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'PAUSED'] as const;

export interface FlagResult {
  flagged: number;
  notified: number;
}

/**
 * Open work of a person who left or lost access is flagged for reassignment (US-M21-09 AC1, US-M01-11, ATOL-413): each
 * open task gets `reassignFlaggedAt` and a `REASSIGN_FLAGGED` timeline event, the reporting manager and the branch
 * manager are told, and one audit entry records the count. The task keeps running its escalation ladder (the ladder
 * already skips an inactive assignee); flagging is idempotent, a task is flagged once until it is reassigned.
 *
 * A change that leaves only some of the person's work behind (a branch move or a removed branch mapping, a new backup,
 * a new manager) flags just the tasks that no longer fit, through `only` (a task filter added to the person's own open
 * tasks).
 */
@Injectable()
export class ReassignFlagService {
  private readonly logger = new Logger(ReassignFlagService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async flagForEmployee(
    employeeId: string,
    reason: string,
    only?: Prisma.TaskWhereInput,
  ): Promise<FlagResult> {
    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, name: true, managerId: true, homeBranchId: true },
    });
    if (!emp) return { flagged: 0, notified: 0 };
    const tasks = await this.prisma.task.findMany({
      take: REPORT_ROW_CAP,
      where: {
        assigneeId: employeeId,
        status: { in: [...OPEN_STATUSES] },
        reassignFlaggedAt: null,
        ...(only ? { AND: [only] } : {}),
      },
      select: { id: true, branchId: true },
    });
    if (!tasks.length) return { flagged: 0, notified: 0 };
    const now = new Date();
    const ids = tasks.map((t) => t.id);
    const flagged = await this.prisma.$transaction(async (tx) => {
      const r = await tx.task.updateMany({
        where: { id: { in: ids }, reassignFlaggedAt: null, status: { in: [...OPEN_STATUSES] } },
        data: { reassignFlaggedAt: now },
      });
      if (!r.count) return 0;
      await tx.taskEvent.createMany({
        data: tasks.map((t) => ({
          taskId: t.id,
          event: 'REASSIGN_FLAGGED',
          data: { employeeId, reason },
        })),
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'Employee',
          entityId: employeeId,
          branchId: emp.homeBranchId,
          after: { tasksFlaggedForReassignment: r.count },
          reason,
        },
        tx,
      );
      return r.count;
    });
    if (!flagged) return { flagged: 0, notified: 0 };
    const notified = await this.tellManagers(emp, flagged);
    return { flagged, notified };
  }

  /** Reporting manager and the home branch's manager (who may be the same person), never the leaver. */
  private async tellManagers(
    emp: { id: string; name: string; managerId: string | null; homeBranchId: string | null },
    count: number,
  ): Promise<number> {
    try {
      const branch = emp.homeBranchId
        ? await this.prisma.branch.findUnique({
            where: { id: emp.homeBranchId },
            select: { managerEmployeeId: true },
          })
        : null;
      const employeeIds = [...new Set([emp.managerId, branch?.managerEmployeeId])].filter(
        (x): x is string => !!x && x !== emp.id,
      );
      if (!employeeIds.length) return 0;
      const users = await this.prisma.user.findMany({
        where: { employeeId: { in: employeeIds }, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!users.length) return 0;
      const res = await this.notifications.notify(
        { userIds: users.map((u) => u.id) },
        {
          type: 'task.reassign_flagged',
          titleKey: 'notif.task_reassign.title',
          bodyKey: 'notif.task_reassign.body',
          params: { name: emp.name, count },
          severity: 'WARN',
          entityType: 'Employee',
          entityId: emp.id,
          deepLink: '/tasks?flagged=true',
          dedupeKey: `reassign:${emp.id}:${count}`,
        },
      );
      return res.created;
    } catch (e) {
      this.logger.warn(`reassignment notice for ${emp.id} failed: ${String(e)}`);
      return 0;
    }
  }

  /** Employee id behind a login, for flows that start from a user id. */
  async employeeOfUser(userId: string): Promise<string | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { employeeId: true },
    });
    return u?.employeeId ?? null;
  }
}
