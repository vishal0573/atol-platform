import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { toPage } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { AccessService } from '../auth/access.service';
import { SessionsService } from '../sessions/sessions.service';
import {
  assignmentScopeAllowed,
  grantViolations,
  GrantRequest,
  hasViolations,
} from './role-grants';
import type {
  CreateRoleDto,
  RoleListQueryDto,
  SetUserRolesDto,
  UpdateRoleDto,
  UserListQueryDto,
} from './dto/access.dto';

const ROLE_SORTS = ['code', 'name', 'createdAt'] as const;
/** The built-in administrator must always be able to manage access, or the system locks itself out. */
const LOCKOUT_GUARD: Record<string, readonly string[]> = {
  ADMIN: ['access.roles', 'access.field_groups'],
};

const setDiff = (before: readonly string[], after: readonly string[]) => ({
  added: after.filter((c) => !before.includes(c)).sort(),
  removed: before.filter((c) => !after.includes(c)).sort(),
});

/** Role and permission administration (ATOL-206). All writes are transactional and audited with before/after sets. */
@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly sessions: SessionsService,
    private readonly scope: ScopeService,
  ) {}

  // ---------------------------------------------------------------- catalogues

  async listPermissions() {
    const rows = await this.prisma.permission.findMany({
      select: { code: true, module: true, action: true, description: true },
      orderBy: { code: 'asc' },
    });
    return { data: rows };
  }

  async listFieldGroups() {
    const rows = await this.prisma.fieldGroup.findMany({
      select: { code: true, name: true, description: true },
      orderBy: { code: 'asc' },
    });
    return { data: rows };
  }

  // ---------------------------------------------------------------- roles

  private summary(role: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    dataScope: string;
    isSystem: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    _count?: { rolePermissions: number; roleFieldGroups: number; userRoles: number };
    roleFieldGroups?: { fieldGroup: { code: string } }[];
  }) {
    const { _count, roleFieldGroups, ...rest } = role;
    return {
      ...rest,
      ...(roleFieldGroups
        ? { fieldGroups: roleFieldGroups.map((g) => g.fieldGroup.code).sort() }
        : {}),
      permissionCount: _count?.rolePermissions,
      fieldGroupCount: _count?.roleFieldGroups,
      userCount: _count?.userRoles,
    };
  }

  async list(query: RoleListQueryDto) {
    const where: Prisma.RoleWhereInput = {
      ...(query.includeInactive ? {} : { isActive: true }),
      ...(query.q
        ? {
            OR: [
              { code: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy = parseSort(query.sort, ROLE_SORTS, [{ code: 'asc' }]);
    return paginate(query, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.role.findMany({
          where,
          orderBy: orderBy as Prisma.RoleOrderByWithRelationInput[],
          skip,
          take,
          include: {
            _count: { select: { rolePermissions: true, roleFieldGroups: true, userRoles: true } },
            roleFieldGroups: { select: { fieldGroup: { select: { code: true } } } },
          },
        }),
        this.prisma.role.count({ where }),
      ]);
      return [rows.map((r) => this.summary(r)), total] as const;
    });
  }

  async get(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        _count: { select: { rolePermissions: true, roleFieldGroups: true, userRoles: true } },
        rolePermissions: { select: { permission: { select: { code: true } } } },
        roleFieldGroups: { select: { fieldGroup: { select: { code: true } } } },
      },
    });
    if (!role) throw new AppException('NOT_FOUND');
    const { rolePermissions, roleFieldGroups, ...rest } = role;
    return {
      ...this.summary(rest),
      permissions: rolePermissions.map((p) => p.permission.code).sort(),
      fieldGroups: roleFieldGroups.map((g) => g.fieldGroup.code).sort(),
    };
  }

  private async resolveCodes(
    kind: 'permission' | 'fieldGroup',
    codes: readonly string[],
    field: string,
  ): Promise<Map<string, string>> {
    const rows =
      kind === 'permission'
        ? await this.prisma.permission.findMany({
            where: { code: { in: [...codes] } },
            select: { id: true, code: true },
          })
        : await this.prisma.fieldGroup.findMany({
            where: { code: { in: [...codes] } },
            select: { id: true, code: true },
          });
    const found = new Map(rows.map((r) => [r.code, r.id]));
    const errors: RawFieldError[] = codes
      .filter((c) => !found.has(c))
      .map((c) => ({ field, code: 'ENUM', params: { values: c } }));
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });
    return found;
  }

  /** A role the actor holds themselves: its rights cannot be edited by that actor (no self-escalation). */
  private assertNotOwnRole(actor: AuthUser, roleCode: string): void {
    if (actor.roles.includes(roleCode)) throw new AppException('ROLE_SELF_EDIT_FORBIDDEN');
  }

  /** The actor may only grant permissions, field groups and data scopes they hold (platform admin excepted). */
  private assertGrantable(actor: AuthUser, req: GrantRequest): void {
    const v = grantViolations(actor, req);
    if (hasViolations(v)) {
      throw new AppException('PRIVILEGE_ESCALATION_FORBIDDEN', {
        permissions: v.permissions.join(', '),
        fieldGroups: v.fieldGroups.join(', '),
        dataScope: v.dataScope ?? '',
      });
    }
  }

  /** The checks of `create` without writing (permission to set field groups, grant limits, codes exist). */
  async previewCreate(actor: AuthUser, dto: CreateRoleDto) {
    if (await this.prisma.role.findUnique({ where: { code: dto.code }, select: { id: true } }))
      throw new AppException('DUPLICATE');
    if (dto.fieldGroups?.length && !actor.permissions.has('access.field_groups')) {
      throw new AppException('FORBIDDEN');
    }
    this.assertGrantable(actor, {
      permissions: dto.permissions,
      fieldGroups: dto.fieldGroups,
      dataScope: dto.dataScope,
    });
    const perms = await this.resolveCodes('permission', dto.permissions ?? [], 'permissions');
    const groups = await this.resolveCodes('fieldGroup', dto.fieldGroups ?? [], 'fieldGroups');
    return { perms, groups };
  }

  async create(actor: AuthUser, dto: CreateRoleDto) {
    const { perms, groups } = await this.previewCreate(actor, dto);
    const role = await this.prisma.$transaction(async (tx) => {
      const created = await tx.role.create({
        data: {
          code: dto.code,
          name: dto.name,
          description: dto.description,
          dataScope: dto.dataScope,
          isSystem: false,
          createdBy: actor.id,
          rolePermissions: {
            create: [...perms.values()].map((permissionId) => ({ permissionId })),
          },
          roleFieldGroups: {
            create: [...groups.values()].map((fieldGroupId) => ({ fieldGroupId })),
          },
        },
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'Role',
          entityId: created.id,
          actorId: actor.id,
          after: {
            ...created,
            permissions: [...perms.keys()].sort(),
            fieldGroups: [...groups.keys()].sort(),
          },
        },
        tx,
      );
      return created;
    });
    return this.get(role.id);
  }

  /** The checks of `update` without writing (system role, role in use, own role, grant limits). Returns the current role. */
  async previewUpdate(actor: AuthUser, id: string, dto: UpdateRoleDto) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { userRoles: true } } },
    });
    if (!role) throw new AppException('NOT_FOUND');
    if (dto.isActive === false && role.isActive) await this.assertDeactivatable(role);
    if (dto.dataScope !== undefined && dto.dataScope !== role.dataScope) {
      this.assertNotOwnRole(actor, role.code);
      this.assertGrantable(actor, { dataScope: dto.dataScope });
    }
    return role;
  }

  async update(actor: AuthUser, id: string, dto: UpdateRoleDto) {
    const role = await this.previewUpdate(actor, id, dto);
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.role.update({ where: { id }, data: dto });
      await this.audit.record(
        {
          action: dto.isActive === false ? 'DEACTIVATE' : 'UPDATE',
          entity: 'Role',
          entityId: id,
          actorId: actor.id,
          before: role,
          after: updated,
        },
        tx,
      );
    });
    // scope or active flag changed: holders must see it on their next principal load
    if (dto.dataScope !== undefined || dto.isActive !== undefined) await this.invalidateHolders(id);
    return this.get(id);
  }

  async deactivate(actor: AuthUser, id: string) {
    return this.update(actor, id, { isActive: false });
  }

  private async assertDeactivatable(role: {
    isSystem: boolean;
    _count: { userRoles: number };
  }): Promise<void> {
    if (role.isSystem) throw new AppException('SYSTEM_ROLE_PROTECTED');
    if (role._count.userRoles > 0) {
      throw new AppException('ROLE_IN_USE', { users: role._count.userRoles });
    }
  }

  // ---------------------------------------------------------------- permission and field-group sets

  async setPermissions(actor: AuthUser, id: string, codes: string[]) {
    return this.replaceSet(actor, id, codes, 'permission');
  }

  async setFieldGroups(actor: AuthUser, id: string, codes: string[]) {
    return this.replaceSet(actor, id, codes, 'fieldGroup');
  }

  /** The role, the codes it holds now and what a replacement would add and remove (no permission checks, no writes). */
  async diffSet(id: string, codes: string[], kind: 'permission' | 'fieldGroup') {
    const role = await this.prisma.role.findUnique({
      where: { id },
      select: { id: true, code: true, name: true },
    });
    if (!role) throw new AppException('NOT_FOUND');
    const current =
      kind === 'permission'
        ? (
            await this.prisma.rolePermission.findMany({
              where: { roleId: id },
              select: { permission: { select: { code: true } } },
            })
          ).map((r) => r.permission.code)
        : (
            await this.prisma.roleFieldGroup.findMany({
              where: { roleId: id },
              select: { fieldGroup: { select: { code: true } } },
            })
          ).map((r) => r.fieldGroup.code);
    return { role, current, diff: setDiff(current, codes) };
  }

  /**
   * Validates a replacement set exactly as `replaceSet` would (role exists, codes exist, lock-out guard, no own-role edit,
   * no privilege escalation) and returns the diff without writing. Used to validate a change request at submit time and
   * again at approval time (G1).
   */
  async previewSet(
    actor: AuthUser,
    id: string,
    codes: string[],
    kind: 'permission' | 'fieldGroup',
  ) {
    const { role, current, diff } = await this.diffSet(id, codes, kind);
    const ids = await this.resolveCodes(kind, codes, 'codes');
    const guard = LOCKOUT_GUARD[role.code];
    if (kind === 'permission' && guard?.some((c) => !codes.includes(c))) {
      throw new AppException('SYSTEM_ROLE_PROTECTED');
    }
    if (diff.added.length || diff.removed.length) this.assertNotOwnRole(actor, role.code);
    this.assertGrantable(
      actor,
      kind === 'permission' ? { permissions: diff.added } : { fieldGroups: diff.added },
    );
    return { role, ids, current, diff };
  }

  private async replaceSet(
    actor: AuthUser,
    id: string,
    codes: string[],
    kind: 'permission' | 'fieldGroup',
  ) {
    const { ids, current, diff } = await this.previewSet(actor, id, codes, kind);
    const affectedUsers = await this.prisma.userRole.count({ where: { roleId: id } });

    if (diff.added.length || diff.removed.length) {
      await this.prisma.$transaction(async (tx) => {
        if (kind === 'permission') {
          if (diff.removed.length) {
            await tx.rolePermission.deleteMany({
              where: { roleId: id, permission: { code: { in: diff.removed } } },
            });
          }
          if (diff.added.length) {
            await tx.rolePermission.createMany({
              data: diff.added.map((c) => ({
                roleId: id,
                permissionId: ids.get(c) as string,
                createdBy: actor.id,
              })),
            });
          }
        } else {
          if (diff.removed.length) {
            await tx.roleFieldGroup.deleteMany({
              where: { roleId: id, fieldGroup: { code: { in: diff.removed } } },
            });
          }
          if (diff.added.length) {
            await tx.roleFieldGroup.createMany({
              data: diff.added.map((c) => ({
                roleId: id,
                fieldGroupId: ids.get(c) as string,
                createdBy: actor.id,
              })),
            });
          }
        }
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'Role',
            entityId: id,
            actorId: actor.id,
            before: {
              [kind === 'permission' ? 'permissions' : 'fieldGroups']: [...current].sort(),
            },
            after: {
              [kind === 'permission' ? 'permissions' : 'fieldGroups']: [...codes].sort(),
              ...diff,
              affectedUsers,
            },
          },
          tx,
        );
      });
      // Role changes apply on the holders' next principal load (cache <= 30 s) / token refresh.
      await this.invalidateHolders(id);
    }
    return {
      roleId: id,
      codes: [...codes].sort(),
      added: diff.added,
      removed: diff.removed,
      affectedUsers,
    };
  }

  private async invalidateHolders(roleId: string): Promise<void> {
    const holders = await this.prisma.userRole.findMany({
      where: { roleId },
      select: { userId: true },
    });
    this.access.invalidateMany(holders.map((h) => h.userId));
  }

  // ---------------------------------------------------------------- user role assignment

  private async requireTarget(actor: AuthUser, userId: string): Promise<void> {
    const where = await this.scope.scoped(actor, 'User', { id: userId });
    const found = await this.prisma.user.findFirst({ where, select: { id: true } });
    if (!found) throw new AppException('NOT_FOUND');
  }

  /** Paged user directory for the access screens. Scoped like every other read; needs access.roles or access.sessions. */
  async listUsers(actor: AuthUser, q: UserListQueryDto) {
    if (!actor.permissions.has('access.roles') && !actor.permissions.has('access.sessions')) {
      throw new AppException('FORBIDDEN');
    }
    const term = q.q?.trim();
    const digits = term?.replace(/\D/g, '');
    const and: Prisma.UserWhereInput[] = [];
    if (term) {
      and.push({
        OR: [
          { email: { contains: term, mode: 'insensitive' } },
          ...(digits ? [{ mobile: { contains: digits } }] : []),
          { employee: { name: { contains: term, mode: 'insensitive' } } },
          { vendorContact: { name: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }
    const where = await this.scope.scoped<Prisma.UserWhereInput>(actor, 'User', { AND: and });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          type: true,
          email: true,
          mobile: true,
          status: true,
          employeeId: true,
          employee: { select: { name: true } },
          vendorContact: { select: { name: true } },
          userRoles: { select: { role: { select: { code: true, name: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    const data = rows.map((u) => ({
      id: u.id,
      name: u.employee?.name ?? u.vendorContact?.name ?? u.email ?? u.mobile,
      email: u.email,
      mobile: u.mobile,
      type: u.type,
      active: u.status === 'ACTIVE',
      status: u.status,
      employeeId: u.employeeId,
      roles: u.userRoles.map((r) => r.role).sort((a, b) => a.code.localeCompare(b.code)),
    }));
    return toPage(data, total, q);
  }

  async getUserRoles(actor: AuthUser, userId: string) {
    await this.requireTarget(actor, userId);
    const rows = await this.prisma.userRole.findMany({
      where: { userId },
      select: {
        scopeType: true,
        scopeId: true,
        role: { select: { id: true, code: true, name: true, dataScope: true, isActive: true } },
      },
      orderBy: { role: { code: 'asc' } },
    });
    return {
      data: rows.map((r) => ({
        ...r.role,
        roleId: r.role.id,
        scopeType: r.scopeType,
        scopeId: r.scopeId,
      })),
    };
  }

  /** The checks of `setUserRoles` without writing (own roles, target, roles exist and may be granted, areas). */
  async previewUserRoles(
    actor: AuthUser,
    userId: string,
    dto: SetUserRolesDto,
    opts: { grants?: boolean } = {},
  ) {
    if (actor.id === userId) throw new AppException('FORBIDDEN');
    await this.requireTarget(actor, userId);
    const roleIds = dto.roles.map((r) => r.roleId);
    if (new Set(roleIds).size !== roleIds.length) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'roles', code: 'UNIQUE' }],
      });
    }
    const roles = await this.prisma.role.findMany({
      where: { id: { in: roleIds }, isActive: true },
      select: { id: true, code: true },
    });
    if (roles.length !== roleIds.length) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'roles', code: 'INVALID_FORMAT' }],
      });
    }
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { type: true },
    });
    if (target?.type === 'VENDOR' && roles.some((r) => r.code !== 'VENDOR')) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'roles', code: 'INVALID_FORMAT' }],
      });
    }
    for (const [i, r] of dto.roles.entries()) {
      if (!assignmentScopeAllowed(actor, r.scopeType, r.scopeId)) {
        throw new AppException('FORBIDDEN');
      }
      if (!!r.scopeType !== !!r.scopeId && r.scopeType !== 'COMPANY') {
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: `roles[${i}].scopeId`, code: 'REQUIRED' }],
        });
      }
    }

    // only roles whose rights the actor could grant themselves (blocks handing out a stronger role)
    const rights =
      opts.grants === false
        ? []
        : await this.prisma.role.findMany({
            where: { id: { in: roleIds } },
            select: {
              dataScope: true,
              rolePermissions: { select: { permission: { select: { code: true } } } },
              roleFieldGroups: { select: { fieldGroup: { select: { code: true } } } },
            },
          });
    for (const r of rights) {
      this.assertGrantable(actor, {
        permissions: r.rolePermissions.map((p) => p.permission.code),
        fieldGroups: r.roleFieldGroups.map((g) => g.fieldGroup.code),
        dataScope: r.dataScope,
      });
    }
    return { roles, roleIds };
  }

  /**
   * Replaces a user's roles. A changed set signs the user out everywhere (ATOL-209) so no stale token carries
   * the old rights. Users cannot change their own roles.
   */
  async setUserRoles(actor: AuthUser, userId: string, dto: SetUserRolesDto) {
    const { roles } = await this.previewUserRoles(actor, userId, dto);

    const before = await this.prisma.userRole.findMany({
      where: { userId },
      select: { roleId: true, scopeType: true, scopeId: true, role: { select: { code: true } } },
    });
    const beforeCodes = before.map((b) => b.role.code);
    const afterCodes = roles.map((r) => r.code);
    const changed =
      JSON.stringify([...before].map((b) => [b.roleId, b.scopeType, b.scopeId]).sort()) !==
      JSON.stringify(
        dto.roles.map((r) => [r.roleId, r.scopeType ?? null, r.scopeId ?? null]).sort(),
      );

    if (changed) {
      await this.prisma.$transaction(async (tx) => {
        await tx.userRole.deleteMany({ where: { userId } });
        await tx.userRole.createMany({
          data: dto.roles.map((r) => ({
            userId,
            roleId: r.roleId,
            scopeType: r.scopeType,
            scopeId: r.scopeId,
            createdBy: actor.id,
          })),
        });
        await this.audit.record(
          {
            action: 'UPDATE',
            entity: 'User',
            entityId: userId,
            actorId: actor.id,
            before: { roles: beforeCodes.sort() },
            after: { roles: afterCodes.sort(), assignments: dto.roles },
            reason: 'ROLES_CHANGED',
          },
          tx,
        );
      });
      await this.sessions.revokeAllSessions(actor, userId, 'ROLES_CHANGED');
    }
    return { userId, roles: afterCodes.sort(), sessionsRevoked: changed };
  }
}
