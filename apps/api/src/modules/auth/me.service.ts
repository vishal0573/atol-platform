import { Injectable } from '@nestjs/common';
import { changeApprovalCodesFor, isAdminOnly } from '@atol/shared';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { hasActiveApprover } from '../../common/guards/admin-approval.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { canDecideAnyApproval } from '../approvals/approval-capability';
import { AccessService } from './access.service';

@Injectable()
export class MeService {
  constructor(
    private readonly access: AccessService,
    private readonly settings: SettingsService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Own language preference (audited); the cached principal is dropped so the next request sees it. */
  async updateLanguage(principal: AuthUser, language: 'en' | 'hi') {
    const next = language === 'hi' ? 'HI' : 'EN';
    const before = await this.prisma.user.findUnique({
      where: { id: principal.id },
      select: { language: true },
    });
    if (!before) throw new AppException('UNAUTHENTICATED');
    if (before.language !== next) {
      await this.prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: principal.id }, data: { language: next } });
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'User',
            entityId: principal.id,
            actorId: principal.id,
            before: { language: before.language },
            after: { language: next },
            reason: 'LANGUAGE_CHANGED',
          },
          tx,
        );
      });
      this.access.invalidate(principal.id);
    }
    return this.get({ ...principal, language });
  }

  /** Branch, reporting line and the delegation currently in force (as delegator or delegate). */
  private async employeeContext(employeeId: string | null) {
    if (!employeeId) return { homeBranch: null, manager: null, backup: null, delegation: null };
    const now = new Date();
    const [emp, delegation] = await Promise.all([
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: {
          homeBranch: { select: { id: true, code: true, name: true } },
          manager: { select: { id: true, name: true, designation: { select: { name: true } } } },
          backup: { select: { id: true, name: true } },
        },
      }),
      this.prisma.delegation.findFirst({
        where: {
          isActive: true,
          fromAt: { lte: now },
          toAt: { gte: now },
          OR: [{ employeeId }, { delegateId: employeeId }],
        },
        orderBy: { fromAt: 'desc' },
        select: {
          id: true,
          employeeId: true,
          fromAt: true,
          toAt: true,
          reason: true,
          employee: { select: { id: true, name: true } },
          delegate: { select: { id: true, name: true } },
        },
      }),
    ]);
    const asDelegator = delegation?.employeeId === employeeId;
    return {
      homeBranch: emp?.homeBranch ?? null,
      manager: emp?.manager
        ? {
            id: emp.manager.id,
            name: emp.manager.name,
            designation: emp.manager.designation.name,
          }
        : null,
      backup: emp?.backup ?? null,
      delegation: delegation
        ? {
            id: delegation.id,
            role: asDelegator ? ('DELEGATOR' as const) : ('DELEGATE' as const),
            counterpart: asDelegator ? delegation.delegate : delegation.employee,
            fromAt: delegation.fromAt,
            toAt: delegation.toAt,
            reason: delegation.reason,
          }
        : null,
    };
  }

  async get(principal: AuthUser) {
    const user = await this.access.loadUser(principal.id);
    if (!user) throw new AppException('UNAUTHENTICATED');
    const roles = user.userRoles.map((ur) => ur.role);
    const fieldGroups = [...principal.fieldGroups].sort();
    const ctx = await this.employeeContext(user.employeeId);
    return {
      id: user.id,
      type: user.type,
      employeeId: user.employeeId ?? null,
      name: user.employee?.name ?? user.vendorContact?.name ?? user.email ?? user.mobile,
      email: user.email,
      mobile: user.mobile,
      language: principal.language,
      mustChangePassword: user.mustChangePassword,
      roles: roles.map((r) => ({ code: r.code, name: r.name, dataScope: r.dataScope })),
      permissions: [...principal.permissions].sort(),
      /** Menu flag: may decide at least one kind of approval (vendor, blacklist, extension, costlier quote). */
      canDecideApprovals: canDecideAnyApproval(principal),
      /** Permission codes whose writes this user sends as a change request instead of saving (D-91, D-97). */
      changeApproval:
        principal.type === 'STAFF'
          ? changeApprovalCodesFor(
              principal.roles,
              isAdminOnly(principal.roles) ? await hasActiveApprover(this.prisma) : false,
            )
          : [],
      fieldGroups,
      dataScope: principal.scope,
      employee: user.employee
        ? {
            id: user.employee.id,
            code: user.employee.code,
            designation: user.employee.designation.name,
            homeBranchId: user.employee.homeBranchId,
          }
        : null,
      vendor: user.vendorContact
        ? { id: user.vendorContact.vendorId, firm: user.vendorContact.vendor.firm }
        : null,
      homeBranch: ctx.homeBranch,
      manager: ctx.manager,
      backup: ctx.backup,
      currentDelegation: ctx.delegation,
      featureFlags: {},
      minAppVersion: {
        partner: await this.settings.get('app.minVersion.partner'),
        team: await this.settings.get('app.minVersion.team'),
        management: await this.settings.get('app.minVersion.management'),
        desktop: await this.settings.get('app.minVersion.desktop'),
      },
    };
  }
}
