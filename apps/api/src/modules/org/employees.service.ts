import { assertNotLastApprover } from '../../common/guards/admin-approval.guard';
import { Injectable } from '@nestjs/common';
import { employeesOwnRecordOnly } from '@atol/shared';
import { Prisma, ScopeType } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeMobile } from '../../common/validation/indian-formats';
import { AccessService } from '../auth/access.service';
import {
  CreateEmployeeDto,
  DeactivateEmployeeDto,
  EmployeeListQueryDto,
  PutEmployeeBranchesDto,
  UpdateEmployeeDto,
} from './dto/org.dto';
import { MAX_REPORTING_DEPTH, reportingDepth, wouldCreateLoop } from './domain/reporting-line';
import { ScopeService } from '../../common/scope';
import { ReassignFlagService } from '../tasks/reassign-flag.service';
import { assertBranchWritable, canSeeBranch } from './org-scope';

const employeeInclude = {
  vertical: { select: { id: true, code: true, name: true } },
  designation: {
    select: { id: true, name: true, level: { select: { id: true, rank: true, name: true } } },
  },
  homeBranch: { select: { id: true, code: true, name: true } },
  manager: { select: { id: true, name: true } },
  backup: { select: { id: true, name: true } },
  employeeBranches: { select: { branchId: true, isPrimary: true } },
  users: { select: { id: true } },
} satisfies Prisma.EmployeeInclude;

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

/** Contact details a CMO / CFO may correct on their own record (doc 03 "S"); nothing that changes scope or reporting. */
const OWN_RECORD_FIELDS: ReadonlySet<string> = new Set(['name', 'mobile', 'email', 'language']);

const fieldErr = (
  field: string,
  code: string,
  params?: Record<string, unknown>,
): RawFieldError => ({
  field,
  code,
  params,
});

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly scope: ScopeService,
    private readonly reassignFlags: ReassignFlagService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  /** Adds `level`, `effectiveStatus` (ON_LEAVE while a delegation is in force) and the current delegate. */
  private async present(row: EmployeeRow) {
    const now = new Date();
    const delegation = await this.prisma.delegation.findFirst({
      where: { employeeId: row.id, isActive: true, fromAt: { lte: now }, toAt: { gte: now } },
      orderBy: { fromAt: 'desc' },
      select: { id: true, delegateId: true, fromAt: true, toAt: true },
    });
    const { users, ...rest } = row;
    return {
      ...rest,
      userId: users?.id ?? null,
      level: row.designation.level,
      effectiveStatus: delegation && row.status === 'ACTIVE' ? 'ON_LEAVE' : row.status,
      currentDelegation: delegation,
    };
  }

  // ------------------------------------------------------------------ queries
  async list(q: EmployeeListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.EmployeeWhereInput[] = [{ deletedAt: null }];
    if (q.q) {
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { code: { contains: q.q, mode: 'insensitive' } },
          { mobile: { contains: q.q.replace(/\D/g, '') || '\u0000' } },
          { email: { contains: q.q, mode: 'insensitive' } },
        ],
      });
    }
    if (q.branchId)
      and.push({
        OR: [
          { homeBranchId: q.branchId },
          { employeeBranches: { some: { branchId: q.branchId } } },
        ],
      });
    if (q.verticalId) and.push({ verticalId: q.verticalId });
    if (q.designationId) and.push({ designationId: q.designationId });
    if (q.managerId) and.push({ managerId: q.managerId });
    if (q.status) and.push({ status: q.status });
    const where = await this.scope.scoped<Prisma.EmployeeWhereInput>(user, 'Employee', {
      AND: and,
    });
    const orderBy = parseSort(q.sort, ['name', 'code', 'createdAt', 'status'], [{ name: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({ where, orderBy, ...toSkipTake(q), include: employeeInclude }),
      this.prisma.employee.count({ where }),
    ]);
    return toPage(
      rows.map(({ users, ...r }) => ({
        ...r,
        userId: users?.id ?? null,
        level: r.designation.level,
      })),
      total,
      q,
    );
  }

  async get(id: string, user: AuthUser) {
    const row = await this.scope.requireVisible(
      user,
      'Employee',
      (where) =>
        this.prisma.employee.findFirst({
          where: where as Prisma.EmployeeWhereInput,
          include: employeeInclude,
        }),
      { id, deletedAt: null },
    );
    return this.present(row);
  }

  // ------------------------------------------------------------------ validation shared by create/update
  private async assertMobileFree(mobile: string, exceptEmployeeId?: string): Promise<void> {
    const [emp, contact] = await Promise.all([
      this.prisma.employee.findFirst({
        where: { mobile, ...(exceptEmployeeId ? { id: { not: exceptEmployeeId } } : {}) },
        select: { name: true },
      }),
      this.prisma.vendorContact.findFirst({ where: { mobile }, select: { name: true } }),
    ]);
    const owner = emp?.name ?? contact?.name;
    if (owner)
      throw new AppException('DUPLICATE', undefined, {
        errors: [fieldErr('mobile', 'UNIQUE', { name: owner })],
      });
  }

  private async assertScope(
    scopeType: ScopeType,
    scopeId: string | null | undefined,
    user: AuthUser,
  ): Promise<void> {
    if (scopeType === 'COMPANY') {
      if (scopeId) throw this.invalid(fieldErr('scopeId', 'INVALID_FORMAT'));
      if (!user.scope.company) throw new AppException('FORBIDDEN');
      return;
    }
    if (!scopeId) throw this.invalid(fieldErr('scopeId', 'REQUIRED_FOR_SCOPE'));
    const found =
      scopeType === 'ZONE'
        ? await this.prisma.zone.findUnique({ where: { id: scopeId }, select: { id: true } })
        : scopeType === 'REGION'
          ? await this.prisma.region.findUnique({ where: { id: scopeId }, select: { id: true } })
          : await this.prisma.branch.findUnique({ where: { id: scopeId }, select: { id: true } });
    if (!found) throw this.invalid(fieldErr('scopeId', 'REF_NOT_FOUND'));
    if (scopeType === 'BRANCH') assertBranchWritable(user, scopeId);
    else if (!user.scope.company) throw new AppException('FORBIDDEN');
  }

  private async assertDesignation(designationId: string, verticalId: string) {
    const d = await this.prisma.designation.findUnique({
      where: { id: designationId },
      include: { level: true },
    });
    if (!d) throw this.invalid(fieldErr('designationId', 'REF_NOT_FOUND'));
    if (!d.isActive) throw this.invalid(fieldErr('designationId', 'REF_INACTIVE'));
    if (d.verticalId && d.verticalId !== verticalId)
      throw this.invalid(fieldErr('designationId', 'INVALID_FORMAT'));
    const vl = await this.prisma.verticalLevel.findUnique({
      where: { verticalId_levelId: { verticalId, levelId: d.levelId } },
    });
    if (vl && !vl.isEnabled) throw this.invalid(fieldErr('designationId', 'LEVEL_OFF'));
    return d;
  }

  private async assertPerson(id: string, field: string, selfId?: string) {
    if (selfId && id === selfId)
      throw this.invalid(fieldErr(field, 'SAME_VALUE', { other: 'employee' }));
    const p = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        isActive: true,
        status: true,
        designation: { select: { level: { select: { rank: true } } } },
      },
    });
    if (!p) throw this.invalid(fieldErr(field, 'REF_NOT_FOUND'));
    if (!p.isActive || p.status === 'EXITED' || p.status === 'INACTIVE')
      throw this.invalid(fieldErr(field, 'REF_INACTIVE'));
    return p;
  }

  /** Manager checks: exists, active, no loop, depth, and a warning when the manager is not senior (needs confirm). */
  private async assertManager(
    managerId: string,
    selfId: string | undefined,
    rank: number,
    confirm: boolean | undefined,
  ): Promise<void> {
    const mgr = await this.assertPerson(managerId, 'managerId', selfId);
    if (selfId) {
      const all = await this.prisma.employee.findMany({ select: { id: true, managerId: true } });
      const map = new Map(all.map((e) => [e.id, e.managerId]));
      if (wouldCreateLoop(selfId, managerId, (id) => map.get(id)))
        throw new AppException('REPORTING_LOOP');
      map.set(selfId, managerId);
      if (reportingDepth(selfId, (id) => map.get(id)) >= MAX_REPORTING_DEPTH)
        throw this.invalid(fieldErr('managerId', 'MAX', { max: MAX_REPORTING_DEPTH }));
    }
    if (mgr.designation.level.rank >= rank && !confirm)
      throw new AppException(
        'CONFIRMATION_REQUIRED',
        { warning: 'MANAGER_NOT_SENIOR' },
        {
          errors: [fieldErr('managerId', 'MANAGER_NOT_SENIOR')],
        },
      );
  }

  // ------------------------------------------------------------------ create / update
  /** G5: CMO / CFO hold `employees.manage` for their own record only (never create, deactivate or change branches). */
  private ownRecordOnly(user: AuthUser): boolean {
    return employeesOwnRecordOnly(user.roles);
  }

  async create(dto: CreateEmployeeDto, user: AuthUser) {
    if (this.ownRecordOnly(user)) throw new AppException('FORBIDDEN');
    const mobile = normalizeMobile(dto.mobile) as string;
    await this.assertMobileFree(mobile);
    const vertical = await this.prisma.vertical.findUnique({ where: { id: dto.verticalId } });
    if (!vertical) throw this.invalid(fieldErr('verticalId', 'REF_NOT_FOUND'));
    const designation = await this.assertDesignation(dto.designationId, dto.verticalId);
    await this.assertScope(dto.scopeType, dto.scopeId, user);
    const homeBranchId = dto.homeBranchId ?? (dto.scopeType === 'BRANCH' ? dto.scopeId : undefined);
    if (homeBranchId) {
      const b = await this.prisma.branch.findUnique({
        where: { id: homeBranchId },
        select: { id: true },
      });
      if (!b) throw this.invalid(fieldErr('homeBranchId', 'REF_NOT_FOUND'));
      assertBranchWritable(user, homeBranchId);
    } else if (!user.scope.company) {
      throw new AppException('FORBIDDEN');
    }
    if (dto.managerId)
      await this.assertManager(
        dto.managerId,
        undefined,
        designation.level.rank,
        dto.confirmWarnings,
      );
    if (dto.backupId) await this.assertPerson(dto.backupId, 'backupId');

    const created = await this.prisma.audited.employee.create({
      data: {
        code: dto.code,
        name: dto.name,
        mobile,
        email: dto.email,
        verticalId: dto.verticalId,
        designationId: dto.designationId,
        scopeType: dto.scopeType,
        scopeId: dto.scopeId ?? null,
        homeBranchId: homeBranchId ?? null,
        managerId: dto.managerId,
        backupId: dto.backupId,
        language: dto.language ?? 'EN',
        joinedOn: dto.joinedOn ? new Date(`${dto.joinedOn}T00:00:00Z`) : undefined,
        createdBy: user.id,
      },
      include: employeeInclude,
    });
    // TODO(ATOL-206/M12): send the invitation (password setup link or OTP) once the access module exposes it.
    return this.present(created);
  }

  async update(id: string, dto: UpdateEmployeeDto, user: AuthUser) {
    if (this.ownRecordOnly(user)) {
      const others = Object.entries(dto).filter(
        ([k, v]) => v !== undefined && !OWN_RECORD_FIELDS.has(k),
      );
      if (id !== user.employeeId || others.length) throw new AppException('FORBIDDEN');
    }
    const current = await this.scope.requireVisible(
      user,
      'Employee',
      (where) =>
        this.prisma.employee.findFirst({
          where: where as Prisma.EmployeeWhereInput,
          include: { designation: { select: { level: { select: { rank: true } } } } },
        }),
      { id, deletedAt: null },
    );
    if (current.status === 'EXITED')
      throw new AppException('INVALID_STATE_TRANSITION', { status: current.status });
    assertBranchWritable(user, current.homeBranchId ?? (user.scope.company ? undefined : null));

    const data: Prisma.EmployeeUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.language !== undefined) data.language = dto.language;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.mobile !== undefined) {
      const mobile = normalizeMobile(dto.mobile) as string;
      if (mobile !== current.mobile) {
        await this.assertMobileFree(mobile, id);
        data.mobile = mobile;
      }
    }
    let rank = current.designation.level.rank;
    if (dto.designationId !== undefined && dto.designationId !== current.designationId) {
      const d = await this.assertDesignation(dto.designationId, current.verticalId);
      data.designationId = d.id;
      rank = d.level.rank;
    }
    const scopeType = dto.scopeType ?? current.scopeType;
    if (dto.scopeType !== undefined || dto.scopeId !== undefined) {
      const scopeId =
        dto.scopeId !== undefined ? dto.scopeId : dto.scopeType ? null : current.scopeId;
      await this.assertScope(scopeType, scopeId, user);
      data.scopeType = scopeType;
      data.scopeId = scopeId;
      if (scopeType === 'BRANCH' && scopeId && dto.homeBranchId === undefined)
        data.homeBranchId = scopeId;
    }
    if (dto.homeBranchId !== undefined) {
      if (dto.homeBranchId) {
        const b = await this.prisma.branch.findUnique({
          where: { id: dto.homeBranchId },
          select: { id: true },
        });
        if (!b) throw this.invalid(fieldErr('homeBranchId', 'REF_NOT_FOUND'));
        assertBranchWritable(user, dto.homeBranchId);
      }
      data.homeBranchId = dto.homeBranchId;
    }
    if (dto.managerId !== undefined) {
      if (dto.managerId) await this.assertManager(dto.managerId, id, rank, dto.confirmWarnings);
      data.managerId = dto.managerId;
    }
    if (dto.backupId !== undefined) {
      if (dto.backupId) await this.assertPerson(dto.backupId, 'backupId', id);
      data.backupId = dto.backupId;
    }
    if (dto.delegateId !== undefined) {
      if (dto.delegateId) await this.assertPerson(dto.delegateId, 'delegateId', id);
      data.delegateId = dto.delegateId;
    }
    const updated = await this.prisma.audited.employee.update({
      where: { id },
      data,
      include: employeeInclude,
    });
    await this.flagTasksAfterChange(current, updated);
    return this.present(updated);
  }

  /**
   * US-M01-11 / ATOL-413: what a move leaves behind waits for a manager to reassign it (open tasks are flagged, the
   * managers are told). A branch move flags the tasks of the old branch, a new backup the tasks that still name the old
   * backup, a new manager the tasks already escalated up the old chain.
   */
  private async flagTasksAfterChange(
    before: { managerId: string | null; backupId: string | null; homeBranchId: string | null },
    after: {
      id: string;
      managerId: string | null;
      backupId: string | null;
      homeBranchId: string | null;
    },
  ): Promise<void> {
    if (before.homeBranchId && after.homeBranchId !== before.homeBranchId)
      await this.reassignFlags.flagForEmployee(after.id, 'BRANCH_CHANGED', {
        branchId: before.homeBranchId,
      });
    if (before.backupId && after.backupId !== before.backupId)
      await this.reassignFlags.flagForEmployee(after.id, 'BACKUP_CHANGED', {
        backupId: before.backupId,
      });
    if (before.managerId && after.managerId !== before.managerId)
      await this.reassignFlags.flagForEmployee(after.id, 'MANAGER_CHANGED', {
        escalationLevel: { gt: 0 },
      });
  }

  // ------------------------------------------------------------------ exit
  /**
   * Marks the employee EXITED: direct reports must move to `reassignToEmployeeId`, sessions end, history stays
   * (US-M01-11). The row is never deleted.
   */
  async deactivate(id: string, dto: DeactivateEmployeeDto, user: AuthUser) {
    if (this.ownRecordOnly(user)) throw new AppException('FORBIDDEN');
    const emp = await this.scope.requireVisible(
      user,
      'Employee',
      (where) =>
        this.prisma.employee.findFirst({
          where: where as Prisma.EmployeeWhereInput,
          include: { users: { select: { id: true } } },
        }),
      { id, deletedAt: null },
    );
    if (emp.status === 'EXITED')
      throw new AppException('INVALID_STATE_TRANSITION', { status: emp.status });
    if (user.employeeId === id) throw new AppException('FORBIDDEN');
    assertBranchWritable(user, emp.homeBranchId ?? (user.scope.company ? undefined : null));

    const reports = await this.prisma.employee.count({
      where: { managerId: id, isActive: true, status: { not: 'EXITED' } },
    });
    if (reports && !dto.reassignToEmployeeId)
      throw new AppException('DEPENDENCIES_EXIST', { entity: 'direct reports', count: reports });
    if (dto.reassignToEmployeeId) {
      await this.assertPerson(dto.reassignToEmployeeId, 'reassignToEmployeeId', id);
    }
    // D-103: an exit that would leave no active MD / Director login is refused, like disabling that login
    await assertNotLastApprover(this.prisma, emp.users ? [emp.users.id] : []);
    const exitedOn = dto.exitedOn ? new Date(`${dto.exitedOn}T00:00:00Z`) : new Date();
    await this.prisma.$transaction(async (tx) => {
      const before = emp;
      const after = await tx.employee.update({
        where: { id },
        data: { status: 'EXITED', isActive: false, exitedOn },
      });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'Employee',
          entityId: id,
          branchId: emp.homeBranchId,
          before,
          after,
          reason: 'Employee exit',
        },
        tx,
      );
      if (reports && dto.reassignToEmployeeId) {
        await tx.employee.updateMany({
          where: { managerId: id, id: { not: dto.reassignToEmployeeId } },
          data: { managerId: dto.reassignToEmployeeId },
        });
        // the receiver may itself have reported to the leaver: they move up to the leaver's manager
        await tx.employee.updateMany({
          where: { id: dto.reassignToEmployeeId, managerId: id },
          data: { managerId: emp.managerId },
        });
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'Employee',
            entityId: id,
            after: { directReportsMovedTo: dto.reassignToEmployeeId, count: reports },
          },
          tx,
        );
      }
      await tx.delegation.updateMany({
        where: { employeeId: id, isActive: true },
        data: { isActive: false },
      });
      if (emp.users) {
        await tx.user.update({ where: { id: emp.users.id }, data: { status: 'DISABLED' } });
        await tx.device.updateMany({
          where: { userId: emp.users.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.refreshToken.updateMany({
          where: { userId: emp.users.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });
    if (emp.users) this.access.invalidate(emp.users.id);
    // open tasks wait for a manager to give them to someone else; the managers are told (ATOL-413, US-M01-11)
    await this.reassignFlags.flagForEmployee(id, 'EMPLOYEE_EXITED');
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ extra branches
  async putBranches(id: string, dto: PutEmployeeBranchesDto, user: AuthUser) {
    if (this.ownRecordOnly(user)) throw new AppException('FORBIDDEN');
    const emp = await this.scope.requireVisible(
      user,
      'Employee',
      (where) => this.prisma.employee.findFirst({ where: where as Prisma.EmployeeWhereInput }),
      { id, deletedAt: null },
    );
    const items = [...new Map(dto.branches.map((b) => [b.branchId, b])).values()];
    const primaries = items.filter((b) => b.isPrimary).length;
    if (items.length && primaries !== 1) throw this.invalid(fieldErr('branches', 'INVALID_FORMAT'));
    const found = await this.prisma.branch.findMany({
      where: { id: { in: items.map((i) => i.branchId) }, isActive: true },
      select: { id: true },
    });
    const ok = new Set(found.map((f) => f.id));
    const errors = items
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => !ok.has(b.branchId))
      .map(({ i }) => fieldErr(`branches[${i}].branchId`, 'REF_NOT_FOUND'));
    if (errors.length) throw this.invalid(...errors);
    for (const b of items) assertBranchWritable(user, b.branchId);

    let before: { branchId: string }[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      before = await tx.employeeBranch.findMany({ where: { employeeId: id } });
      await tx.employeeBranch.deleteMany({ where: { employeeId: id } });
      if (items.length)
        await tx.employeeBranch.createMany({
          data: items.map((b) => ({
            employeeId: id,
            branchId: b.branchId,
            isPrimary: b.isPrimary,
            createdBy: user.id,
          })),
        });
      const primary = items.find((b) => b.isPrimary);
      if (primary && primary.branchId !== emp.homeBranchId)
        await tx.employee.update({ where: { id }, data: { homeBranchId: primary.branchId } });
      const after = await tx.employeeBranch.findMany({ where: { employeeId: id } });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmployeeBranch',
          entityId: id,
          branchId: emp.homeBranchId,
          before,
          after,
        },
        tx,
      );
      return after;
    });
    // US-M01-12 AC3: open tasks of a branch the person no longer covers wait for reassignment
    const covered = new Set(result.map((b) => b.branchId));
    const home = result.find((b) => b.isPrimary)?.branchId ?? emp.homeBranchId;
    if (home) covered.add(home);
    const removed = [...new Set([...before.map((b) => b.branchId), emp.homeBranchId])].filter(
      (b): b is string => !!b && !covered.has(b),
    );
    if (removed.length)
      await this.reassignFlags.flagForEmployee(id, 'BRANCH_MAPPING_REMOVED', {
        branchId: { in: removed },
      });
    return result;
  }

  canSeeEmployeeBranch(user: AuthUser, branchId: string | null): boolean {
    return canSeeBranch(user, branchId);
  }
}
