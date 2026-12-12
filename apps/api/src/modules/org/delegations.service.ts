import { employeesOwnRecordOnly } from '@atol/shared';
import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateDelegationDto } from './dto/org.dto';
import { isDelegationActive } from './domain/delegation';
import { canSeeBranch } from './org-scope';
import { LIST_CAP } from '../../common/dto/query-caps';

@Injectable()
export class DelegationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Who may manage `employeeId`'s delegations (api spec 6.2: "employees.manage / auth (self)"):
   * the person themself, anyone with employees.manage, or a branch lead with employees.delegate whose
   * scope contains the employee's branch (US-M01-10: the Branch Manager sets leave delegates).
   */
  private async authorise(employeeId: string, user: AuthUser) {
    const emp = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: {
        id: true,
        homeBranchId: true,
        isActive: true,
        employeeBranches: { select: { branchId: true } },
      },
    });
    if (!emp) throw new AppException('NOT_FOUND');
    const self = user.employeeId === employeeId;
    // CMO / CFO hold employees.manage for their own record only (doc 03 "S", G5)
    const manage = user.permissions.has('employees.manage') && !employeesOwnRecordOnly(user.roles);
    const delegate = user.permissions.has('employees.delegate');
    const branches = [emp.homeBranchId, ...emp.employeeBranches.map((b) => b.branchId)];
    const inScope =
      user.scope.company ||
      branches.some((b) => canSeeBranch(user, b) && user.scope.scope !== 'OWN');
    if (!(self || (manage && inScope) || (delegate && user.scope.scope !== 'OWN' && inScope)))
      throw new AppException(inScope || self ? 'FORBIDDEN' : 'NOT_FOUND');
    return emp;
  }

  async list(employeeId: string, user: AuthUser) {
    await this.authorise(employeeId, user);
    const now = new Date();
    const rows = await this.prisma.delegation.findMany({
      take: LIST_CAP,
      where: { employeeId },
      orderBy: { fromAt: 'desc' },
      include: { delegate: { select: { id: true, name: true } } },
    });
    return rows.map((d) => ({ ...d, inForce: isDelegationActive(d, now) }));
  }

  async create(employeeId: string, dto: CreateDelegationDto, user: AuthUser) {
    const emp = await this.authorise(employeeId, user);
    if (!emp.isActive) throw new AppException('INVALID_STATE_TRANSITION');
    const fromAt = new Date(dto.fromAt);
    const toAt = new Date(dto.toAt);
    const bad = (code: string, field: string) =>
      new AppException('VALIDATION_FAILED', undefined, { errors: [{ field, code }] });
    if (toAt <= fromAt) throw bad('INVALID_DATE_RANGE', 'toAt');
    if (toAt <= new Date()) throw bad('INVALID_DATE_RANGE', 'toAt');
    if (dto.delegateId === employeeId) throw bad('SAME_VALUE', 'delegateId');

    const delegate = await this.prisma.employee.findFirst({
      where: { id: dto.delegateId, deletedAt: null },
      select: {
        isActive: true,
        status: true,
        scopeType: true,
        homeBranchId: true,
        employeeBranches: { select: { branchId: true } },
      },
    });
    if (!delegate) throw bad('REF_NOT_FOUND', 'delegateId');
    if (!delegate.isActive || delegate.status === 'EXITED' || delegate.status === 'INACTIVE')
      throw bad('REF_INACTIVE', 'delegateId');
    // the delegate must work in one of the leaver's branches unless they hold a wider (zone/region/company) post
    const mine = new Set(
      [emp.homeBranchId, ...emp.employeeBranches.map((b) => b.branchId)].filter(Boolean),
    );
    const theirs = [delegate.homeBranchId, ...delegate.employeeBranches.map((b) => b.branchId)];
    const shares = theirs.some((b) => b && mine.has(b));
    if (mine.size && !shares && delegate.scopeType === 'BRANCH')
      throw bad('SAME_BRANCH_REQUIRED', 'delegateId');

    const overlap = await this.prisma.delegation.findFirst({
      where: { employeeId, isActive: true, fromAt: { lte: toAt }, toAt: { gte: fromAt } },
    });
    if (overlap) throw new AppException('DELEGATION_OVERLAP');

    return this.prisma.audited.delegation.create({
      data: {
        employeeId,
        delegateId: dto.delegateId,
        fromAt,
        toAt,
        reason: dto.reason,
        createdBy: user.id,
      },
    });
  }

  /** DELETE: the delegation is ended (isActive=false), the row stays for history. */
  async end(employeeId: string, delegationId: string, user: AuthUser): Promise<void> {
    await this.authorise(employeeId, user);
    const d = await this.prisma.delegation.findFirst({ where: { id: delegationId, employeeId } });
    if (!d) throw new AppException('NOT_FOUND');
    if (d.isActive)
      await this.prisma.audited.delegation.update({
        where: { id: d.id },
        data: { isActive: false },
      });
  }
}
