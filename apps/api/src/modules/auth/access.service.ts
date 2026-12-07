import { Injectable } from '@nestjs/common';
import { DataScope } from '@atol/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { AuthUser, ResolvedScope } from '../../common/auth-user';
import { widestScope } from './domain/scope';

const PRINCIPAL_TTL_MS = 30_000;
/** Access tokens live 15 min; a revoked device id is rejected for that long (doc 06 section 2.2). */
const REVOKED_DEVICE_TTL_SEC = 15 * 60;
const revokedKey = (deviceRowId: string) => `revoked_did:${deviceRowId}`;

const userInclude = {
  employee: { include: { employeeBranches: true, designation: true } },
  vendorContact: { include: { vendor: true } },
  userRoles: {
    where: { role: { isActive: true } },
    include: {
      role: {
        include: {
          rolePermissions: { include: { permission: true } },
          roleFieldGroups: { include: { fieldGroup: true } },
        },
      },
    },
  },
} satisfies Prisma.UserInclude;

export type UserWithAccess = Prisma.UserGetPayload<{ include: typeof userInclude }>;

/**
 * Loads the effective access of a user (roles, permissions, data scope). Principals are cached in-process for 30 s
 * (doc 06 uses 60 s + a Redis permission version; swap in when multiple instances run). Logout/revoke invalidates.
 */
@Injectable()
export class AccessService {
  private readonly cache = new Map<string, { at: number; user: AuthUser | null }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  invalidate(userId: string): void {
    for (const key of this.cache.keys()) if (key.startsWith(`${userId}:`)) this.cache.delete(key);
  }

  invalidateMany(userIds: readonly string[]): void {
    for (const id of userIds) this.invalidate(id);
  }

  /** Marks a device row as signed out so its still-valid access tokens stop working on every instance. */
  async markDeviceRevoked(deviceRowId: string): Promise<void> {
    await this.redis.cache
      .set(revokedKey(deviceRowId), '1', 'EX', REVOKED_DEVICE_TTL_SEC)
      .catch(() => null);
  }

  /** Called when a device signs in again (same row is reused). */
  async clearDeviceRevoked(deviceRowId: string): Promise<void> {
    await this.redis.cache.del(revokedKey(deviceRowId)).catch(() => null);
  }

  async isDeviceRevoked(deviceRowId: string): Promise<boolean> {
    return (await this.redis.cache.exists(revokedKey(deviceRowId)).catch(() => 0)) === 1;
  }

  loadUser(userId: string): Promise<UserWithAccess | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, include: userInclude });
  }

  async getPrincipal(userId: string, deviceId: string): Promise<AuthUser | null> {
    const key = `${userId}:${deviceId}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < PRINCIPAL_TTL_MS) return hit.user;

    const principal = await this.buildPrincipal(userId, deviceId);
    this.cache.set(key, { at: Date.now(), user: principal });
    return principal;
  }

  /** Principal for background jobs (daily briefing, digests): same permissions and scope as a login, no device. */
  getJobPrincipal(userId: string): Promise<AuthUser | null> {
    return this.buildPrincipal(userId, null);
  }

  private async buildPrincipal(userId: string, deviceId: string | null): Promise<AuthUser | null> {
    const user = await this.loadUser(userId);
    if (!user || user.status !== 'ACTIVE') return null;
    if (deviceId !== null) {
      const device = await this.prisma.device.findFirst({ where: { id: deviceId, userId } });
      if (!device || device.revokedAt) return null;
    }
    if (user.type === 'STAFF' && user.employee && !user.employee.isActive) return null;

    const roles = user.userRoles.map((ur) => ur.role);
    const permissions = new Set(
      roles.flatMap((r) => r.rolePermissions.map((rp) => rp.permission.code)),
    );
    return {
      id: user.id,
      type: user.type,
      employeeId: user.employeeId ?? undefined,
      vendorId: user.vendorContact?.vendorId,
      deviceId: deviceId ?? 'job',
      roles: roles.map((r) => r.code),
      permissions,
      fieldGroups: new Set(roles.flatMap((r) => r.roleFieldGroups.map((g) => g.fieldGroup.code))),
      language: user.language === 'HI' ? 'hi' : 'en',
      mustChangePassword: user.mustChangePassword,
      scope: await this.resolveScope(user),
    };
  }

  /** Widest role scope, limited by the employee's own area (doc 03 section 2). */
  async resolveScope(user: UserWithAccess): Promise<ResolvedScope> {
    if (user.type === 'VENDOR') {
      return {
        scope: 'OWN',
        company: false,
        zoneIds: [],
        regionIds: [],
        branchIds: [],
        vendorId: user.vendorContact?.vendorId,
      };
    }
    const roleScope: DataScope = widestScope(user.userRoles.map((ur) => ur.role.dataScope));
    const emp = user.employee;
    const base = {
      zoneIds: [] as string[],
      regionIds: [] as string[],
      branchIds: [] as string[],
      verticalId: emp?.verticalId,
    };
    if (!emp) return { scope: 'OWN', company: false, ...base };

    const areaType = emp.scopeType;
    let company = false;
    const area =
      areaType === 'COMPANY'
        ? 'COMPANY'
        : areaType === 'ZONE'
          ? 'ZONE'
          : areaType === 'REGION'
            ? 'REGION'
            : 'BRANCH';
    const rank: DataScope[] = ['COMPANY', 'VERTICAL', 'ZONE', 'REGION', 'BRANCH', 'TEAM', 'OWN'];
    // never wider than the role allows, never wider than the employee area
    const effective: DataScope = rank.indexOf(roleScope) >= rank.indexOf(area) ? roleScope : area;

    if (effective === 'COMPANY' || effective === 'VERTICAL') {
      company = effective === 'COMPANY';
    } else if (effective === 'ZONE' && emp.scopeId) {
      base.zoneIds = [emp.scopeId];
      base.regionIds = (
        await this.prisma.region.findMany({ where: { zoneId: emp.scopeId }, select: { id: true } })
      ).map((r) => r.id);
      base.branchIds = (
        await this.prisma.branch.findMany({ where: { zoneId: emp.scopeId }, select: { id: true } })
      ).map((b) => b.id);
    } else if (effective === 'REGION' && emp.scopeId) {
      base.regionIds = [emp.scopeId];
      base.branchIds = (
        await this.prisma.branch.findMany({
          where: { regionId: emp.scopeId },
          select: { id: true },
        })
      ).map((b) => b.id);
    } else {
      const ids = new Set<string>(emp.employeeBranches.map((eb) => eb.branchId));
      if (emp.homeBranchId) ids.add(emp.homeBranchId);
      if (areaType === 'BRANCH' && emp.scopeId) ids.add(emp.scopeId);
      base.branchIds = [...ids];
    }
    return { scope: effective, company, ...base };
  }
}
