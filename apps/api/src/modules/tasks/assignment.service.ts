import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { Assignment, Candidate, chooseAssignment } from './domain/assignment';
import { ACTIVE_TASK } from './domain/task.machine';

const EXECUTIVE_RANK = 9;

/** Finds the assignee and backup for a branch task (see `domain/assignment.ts`). */
@Injectable()
export class TaskAssignment {
  constructor(private readonly prisma: PrismaService) {}

  async pick(branchId: string, at = new Date()): Promise<Assignment> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { managerEmployeeId: true },
    });
    const people = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        designation: { level: { rank: EXECUTIVE_RANK } },
        OR: [{ homeBranchId: branchId }, { employeeBranches: { some: { branchId } } }],
      },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        backupId: true,
        vertical: { select: { code: true } },
      },
    });
    // Operations executives handle branch acknowledgement; fall back to any executive of the branch
    const ops = people.filter((p) => p.vertical.code === 'OPERATIONS');
    const pool = ops.length ? ops : people;

    const delegations = await this.prisma.delegation.findMany({
      where: {
        isActive: true,
        fromAt: { lte: at },
        toAt: { gte: at },
        employeeId: { in: pool.map((p) => p.id) },
      },
      select: { employeeId: true, delegateId: true },
    });
    const delegateOf = new Map(delegations.map((d) => [d.employeeId, d.delegateId]));
    const delegates = await this.prisma.employee.findMany({
      where: {
        id: { in: [...delegateOf.values()] },
        isActive: true,
        deletedAt: null,
        status: 'ACTIVE',
      },
      select: { id: true, code: true, name: true },
    });
    const delegateRows = new Map(delegates.map((d) => [d.id, d]));

    const usable = new Map<string, { id: string; order: string; backupId: string | null }>();
    for (const p of pool) {
      const away = p.status !== 'ACTIVE' || delegateOf.has(p.id);
      if (!away) {
        usable.set(p.id, { id: p.id, order: p.code ?? p.name, backupId: p.backupId });
        continue;
      }
      // on leave: the delegate stands in; none = this person is skipped (the backup executive takes over)
      const d = delegateRows.get(delegateOf.get(p.id) ?? '');
      if (d && !usable.has(d.id))
        usable.set(d.id, { id: d.id, order: d.code ?? d.name, backupId: null });
    }
    const ids = [...usable.keys()];
    const loads = ids.length
      ? await this.prisma.task.groupBy({
          by: ['assigneeId'],
          where: { assigneeId: { in: ids }, status: { in: [...ACTIVE_TASK] } },
          _count: { _all: true },
        })
      : [];
    const loadOf = new Map(loads.map((l) => [l.assigneeId, l._count._all]));
    const candidates: Candidate[] = [...usable.values()].map((u) => ({
      ...u,
      load: loadOf.get(u.id) ?? 0,
    }));
    const activeBackups = new Set(
      (
        await this.prisma.employee.findMany({
          where: {
            id: { in: candidates.flatMap((c) => (c.backupId ? [c.backupId] : [])) },
            isActive: true,
            deletedAt: null,
            status: 'ACTIVE',
          },
          select: { id: true },
        })
      ).map((e) => e.id),
    );
    return chooseAssignment(candidates, activeBackups, branch?.managerEmployeeId ?? null);
  }
}
