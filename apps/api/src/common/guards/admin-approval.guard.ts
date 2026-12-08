import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ADMIN_APPROVAL_CODES, isAdminOnly } from '@atol/shared';
import { AuditService } from '../audit/audit.service';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../auth-user';
import { OPERATIONAL_ACTION_KEY, REQUIRE_PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { AppException } from '../exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Reason written to the audit trail when the administrator writes directly for want of an approver (D-97). */
export const BOOTSTRAP_REASON =
  'Bootstrap exception (D-97): no active MD or Director exists, so the administrator wrote directly';

/** True while at least one active MD or Director login exists, i.e. somebody who can decide a request. */
export async function hasActiveApprover(prisma: PrismaService): Promise<boolean> {
  const n = await prisma.user.count({
    where: {
      type: 'STAFF',
      status: 'ACTIVE',
      userRoles: { some: { role: { code: { in: ['MD', 'DIRECTOR'] }, isActive: true } } },
    },
  });
  return n > 0;
}

/**
 * D-97: the administrator's role-permission and field-group changes go through a change request that an MD or Director
 * decides. Runs after `PermissionsGuard` (which has checked the permission) and refuses the direct write with 403
 * `APPROVAL_REQUIRED`, like it does for an MD / Director. Bootstrap exception: with no active MD or Director the write is
 * allowed and audited with that reason.
 */
@Injectable()
export class AdminApprovalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cls: ClsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest() as {
      user?: AuthUser;
      method?: string;
      originalUrl?: string;
    };
    const user = req.user;
    if (!user || user.type !== 'STAFF' || !isAdminOnly(user.roles)) return true;
    if (SAFE_METHODS.has(String(req.method).toUpperCase())) return true;
    const targets = [context.getHandler(), context.getClass()];
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRE_PERMISSIONS_KEY,
      targets,
    );
    if (!required?.some((c) => (ADMIN_APPROVAL_CODES as readonly string[]).includes(c)))
      return true;
    if (this.reflector.getAllAndOverride<boolean>(OPERATIONAL_ACTION_KEY, targets)) return true;
    if (await hasActiveApprover(this.prisma))
      throw new AppException('FORBIDDEN', { reason: 'APPROVAL_REQUIRED' });
    const path = String(req.originalUrl ?? '').split('?')[0];
    if (this.cls.isActive()) this.cls.set('reason', BOOTSTRAP_REASON);
    await this.audit.record({
      action: 'UPDATE',
      entity: 'AccessBootstrapWrite',
      entityId: null,
      actorId: user.id,
      after: { method: req.method, path, permission: required.join(',') },
      reason: BOOTSTRAP_REASON,
    });
    return true;
  }
}
