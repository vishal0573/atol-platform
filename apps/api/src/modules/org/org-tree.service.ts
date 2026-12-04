import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ChainEmployee, resolveEscalationChain } from './domain/reporting-line';
import { activeDelegation } from './domain/delegation';
import { ScopeService } from '../../common/scope';
import { branchScope, seesWholeCompany } from './org-scope';

const isOpen = (e: { isActive: boolean; status: string }) =>
  e.isActive && e.status !== 'EXITED' && e.status !== 'INACTIVE';

@Injectable()
export class OrgTreeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /** company > zones > regions > branches (> people), scope-limited; a missing/inactive head shows `vacant: true`. */
  async tree(user: AuthUser, includeEmployees: boolean) {
    const branchWhere = { AND: [branchScope(user), { isActive: true }] };
    const branches = await this.prisma.branch.findMany({
      where: branchWhere,
      orderBy: { code: 'asc' },
      include: {
        managerEmployee: { select: { id: true, name: true, isActive: true, status: true } },
      },
    });
    const regionIds = [...new Set(branches.map((b) => b.regionId))];
    const wholeCompany = seesWholeCompany(user);
    const regions = await this.prisma.region.findMany({
      where: { isActive: true, ...(wholeCompany ? {} : { id: { in: regionIds } }) },
      orderBy: { code: 'asc' },
      include: {
        managerEmployee: { select: { id: true, name: true, isActive: true, status: true } },
      },
    });
    const zoneIds = [...new Set(regions.map((r) => r.zoneId))];
    const zones = await this.prisma.zone.findMany({
      where: { isActive: true, ...(wholeCompany ? {} : { id: { in: zoneIds } }) },
      orderBy: { code: 'asc' },
      include: { headEmployee: { select: { id: true, name: true, isActive: true, status: true } } },
    });

    const people = includeEmployees
      ? await this.prisma.employee.findMany({
          where: await this.scope.scoped(user, 'Employee', { deletedAt: null, isActive: true }),
          select: {
            id: true,
            name: true,
            homeBranchId: true,
            managerId: true,
            status: true,
            designation: { select: { name: true, level: { select: { rank: true } } } },
          },
          orderBy: { name: 'asc' },
        })
      : [];

    const head = (
      e: { id: string; name: string; isActive: boolean; status: string } | null,
    ): { id: string; name: string } | null => (e && isOpen(e) ? { id: e.id, name: e.name } : null);

    return {
      name: 'ATOL',
      zones: zones.map((z) => {
        const h = head(z.headEmployee);
        return {
          id: z.id,
          code: z.code,
          name: z.name,
          head: h,
          vacant: !h,
          regions: regions
            .filter((r) => r.zoneId === z.id)
            .map((r) => {
              const m = head(r.managerEmployee);
              return {
                id: r.id,
                code: r.code,
                name: r.name,
                manager: m,
                vacant: !m,
                branches: branches
                  .filter((b) => b.regionId === r.id)
                  .map((b) => {
                    const bm = head(b.managerEmployee);
                    return {
                      id: b.id,
                      code: b.code,
                      name: b.name,
                      manager: bm,
                      vacant: !bm,
                      ...(includeEmployees
                        ? {
                            employees: people
                              .filter((p) => p.homeBranchId === b.id)
                              .map((p) => ({
                                id: p.id,
                                name: p.name,
                                designation: p.designation.name,
                                levelRank: p.designation.level.rank,
                                status: p.status,
                              })),
                          }
                        : {}),
                    };
                  }),
              };
            }),
        };
      }),
    };
  }

  /** People tree following manager links (the "org chart"), scope-limited, depth-bounded. */
  async reportingTree(user: AuthUser, rootId?: string, depth = 9) {
    const all = await this.prisma.employee.findMany({
      where: await this.scope.scoped(user, 'Employee', { deletedAt: null }),
      select: {
        id: true,
        name: true,
        managerId: true,
        status: true,
        isActive: true,
        homeBranch: { select: { code: true } },
        vertical: { select: { code: true } },
        designation: { select: { name: true, level: { select: { rank: true } } } },
      },
      orderBy: [{ designation: { level: { rank: 'asc' } } }, { name: 'asc' }],
    });
    const ids = new Set(all.map((e) => e.id));
    const children = new Map<string | null, typeof all>();
    for (const e of all.filter((x) => isOpen(x))) {
      // a person whose manager is outside the caller's scope becomes a root of the visible tree
      const key = e.managerId && ids.has(e.managerId) ? e.managerId : null;
      (children.get(key) ?? children.set(key, []).get(key))?.push(e);
    }
    if (rootId && !ids.has(rootId)) throw new AppException('NOT_FOUND');
    const build = (e: (typeof all)[number], level: number): unknown => ({
      id: e.id,
      name: e.name,
      designation: e.designation.name,
      levelRank: e.designation.level.rank,
      vertical: e.vertical.code,
      branch: e.homeBranch?.code ?? null,
      status: e.status,
      reports: level >= depth ? [] : (children.get(e.id) ?? []).map((c) => build(c, level + 1)),
    });
    const roots = rootId ? all.filter((e) => e.id === rootId) : (children.get(null) ?? []);
    return { roots: roots.map((r) => build(r, 1)) };
  }

  // ------------------------------------------------------------------ escalation chain (US-M01-07/08)
  /**
   * Resolves the superiors of an employee at `at` (default now): switched-off levels and vacant posts are
   * skipped, a manager on leave is replaced by the delegate. Exported for the timers module (M07).
   */
  async resolveChain(employeeId: string, at = new Date()) {
    const start = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: { id: true, name: true, verticalId: true, backupId: true },
    });
    if (!start) throw new AppException('NOT_FOUND');

    const rows = await this.prisma.employee.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        mobile: true,
        managerId: true,
        status: true,
        isActive: true,
        designation: { select: { level: { select: { id: true, rank: true, name: true } } } },
      },
    });
    const delegations = await this.prisma.delegation.findMany({
      where: { isActive: true, fromAt: { lte: at }, toAt: { gte: at } },
      select: { employeeId: true, delegateId: true, fromAt: true, toAt: true, isActive: true },
    });
    const delegateOf = new Map<string, string>();
    const byEmployee = new Map<string, typeof delegations>();
    for (const d of delegations)
      byEmployee.set(d.employeeId, [...(byEmployee.get(d.employeeId) ?? []), d]);
    for (const [empId, list] of byEmployee) {
      const d = activeDelegation(list, at);
      if (d) delegateOf.set(empId, d.delegateId);
    }

    const employees = new Map<string, ChainEmployee>(
      rows.map((r) => [
        r.id,
        {
          id: r.id,
          name: r.name,
          managerId: r.managerId,
          levelRank: r.designation.level.rank,
          isActive: isOpen(r),
          onLeave: r.status === 'ON_LEAVE' || delegateOf.has(r.id),
        },
      ]),
    );
    const mobiles = new Map(rows.map((r) => [r.id, r.mobile]));
    const levelNames = new Map(
      rows.map((r) => [r.designation.level.rank, r.designation.level.name]),
    );

    const verticalLevels = await this.prisma.verticalLevel.findMany({
      where: { verticalId: start.verticalId },
      include: { level: { select: { rank: true } } },
    });
    const allLevels = await this.prisma.level.findMany({
      select: { rank: true, isActive: true, name: true },
    });
    for (const l of allLevels) levelNames.set(l.rank, l.name);
    const off = new Set(verticalLevels.filter((v) => !v.isEnabled).map((v) => v.level.rank));
    const enabledRanks = new Set(
      allLevels.filter((l) => l.isActive && !off.has(l.rank)).map((l) => l.rank),
    );

    const top = [...employees.values()]
      .filter((e) => e.isActive && e.levelRank <= 2 && e.id !== employeeId)
      .sort((a, b) => b.levelRank - a.levelRank);

    const resolved = resolveEscalationChain({
      startId: employeeId,
      employees,
      enabledRanks,
      activeDelegateOf: (id) => delegateOf.get(id),
      topFallback: top,
    });
    const view = (id: string) => ({
      employeeId: id,
      name: employees.get(id)?.name ?? '',
      mobile: mobiles.get(id) ?? null,
      levelRank: employees.get(id)?.levelRank ?? 0,
    });
    return {
      employeeId,
      assignee: view(employeeId),
      backup:
        start.backupId && employees.get(start.backupId)?.isActive ? view(start.backupId) : null,
      steps: resolved.steps.map((s, i) => ({
        order: i + 1,
        ...s,
        levelName: levelNames.get(s.levelRank) ?? null,
        mobile: mobiles.get(s.employeeId) ?? null,
      })),
      skipped: resolved.skipped.map((s) => ({
        ...s,
        levelName: levelNames.get(s.levelRank) ?? null,
        note: `L${s.levelRank} skipped: ${s.reason === 'VACANT' ? 'vacant' : 'level off'}`,
      })),
    };
  }

  /** Chain for a branch: starts from the Branch Manager's own superiors, with the BM as first step. */
  /** The chain of an employee the caller may see (same Employee scope as `GET /employees/:id`); else 404 (ATOL-641). */
  async resolveChainFor(employeeId: string, user: AuthUser) {
    await this.scope.requireVisible(
      user,
      'Employee',
      (where) => this.prisma.employee.findFirst({ where, select: { id: true } }),
      { id: employeeId, deletedAt: null },
    );
    return this.resolveChain(employeeId);
  }

  async resolveBranchChain(branchId: string, user: AuthUser, at = new Date()) {
    const branch = await this.prisma.branch.findFirst({
      where: { AND: [{ id: branchId }, branchScope(user)] },
      select: { id: true, managerEmployeeId: true },
    });
    if (!branch) throw new AppException('NOT_FOUND');
    if (!branch.managerEmployeeId) {
      return { branchId, warnings: ['NO_BRANCH_MANAGER'], steps: [], skipped: [] };
    }
    const chain = await this.resolveChain(branch.managerEmployeeId, at);
    const bm = chain.assignee;
    return {
      branchId,
      warnings: [] as string[],
      steps: [
        {
          order: 1,
          employeeId: bm.employeeId,
          name: bm.name,
          mobile: bm.mobile,
          levelRank: bm.levelRank,
          levelName: null,
          onLeave: false,
        },
        ...chain.steps.map((s) => ({ ...s, order: s.order + 1 })),
      ],
      skipped: chain.skipped,
    };
  }
}
