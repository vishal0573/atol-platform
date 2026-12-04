import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessService } from '../auth/access.service';
import { RealtimeService } from '../realtime/realtime.service';
import type { RegisterDeviceDto } from './dto/sessions.dto';

const deviceSelect = {
  id: true,
  deviceId: true,
  platform: true,
  appFlavor: true,
  appVersion: true,
  name: true,
  firstSeenAt: true,
  lastSeenAt: true,
  revokedAt: true,
} as const;

/** Devices and remote logout (ATOL-209) plus push-token registration (ATOL-223). */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Active devices of a user, most recently seen first. `currentRowId` flags the caller's own device. */
  async listDevices(userId: string, currentRowId?: string) {
    const rows = await this.prisma.device.findMany({
      where: { userId, revokedAt: null },
      select: deviceSelect,
      orderBy: { lastSeenAt: 'desc' },
    });
    return {
      data: rows.map(({ revokedAt: _revokedAt, ...d }) => ({
        ...d,
        current: d.id === currentRowId,
      })),
    };
  }

  /** PUT /me/devices/current: refresh push token / app version / label of the calling device. */
  async registerCurrentDevice(user: AuthUser, dto: RegisterDeviceDto): Promise<void> {
    const res = await this.prisma.device.updateMany({
      where: { id: user.deviceId, userId: user.id, revokedAt: null },
      data: {
        ...(dto.fcmToken !== undefined ? { fcmToken: dto.fcmToken } : {}),
        ...(dto.appVersion !== undefined ? { appVersion: dto.appVersion } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        lastSeenAt: new Date(),
      },
    });
    if (res.count !== 1) throw new AppException('DEVICE_REVOKED');
  }

  /** Signs one device out: refresh tokens revoked, access tokens rejected, sockets closed. */
  async revokeDevice(actor: AuthUser, targetUserId: string, deviceRowId: string, reason: string) {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceRowId, userId: targetUserId, revokedAt: null },
      select: deviceSelect,
    });
    if (!device) throw new AppException('NOT_FOUND');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.device.update({ where: { id: device.id }, data: { revokedAt: now } });
      await tx.refreshToken.updateMany({
        where: { deviceId: device.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'Device',
          entityId: device.id,
          actorId: actor.id,
          before: { revokedAt: null, deviceId: device.deviceId, platform: device.platform },
          after: { revokedAt: now, userId: targetUserId },
          reason,
        },
        tx,
      );
    });
    this.access.invalidate(targetUserId);
    await this.access.markDeviceRevoked(device.id);
    await this.realtime.revokeSessions(targetUserId, reason, device.id);
  }

  /**
   * Signs a user out everywhere (admin revoke, role change, deactivation). Returns how many devices were closed.
   */
  async revokeAllSessions(
    actor: AuthUser | null,
    targetUserId: string,
    reason: string,
  ): Promise<number> {
    const devices = await this.prisma.device.findMany({
      where: { userId: targetUserId, revokedAt: null },
      select: { id: true },
    });
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.device.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit.record(
        {
          action: 'LOGOUT',
          entity: 'User',
          entityId: targetUserId,
          actorId: actor?.id ?? null,
          after: { allDevices: true, devices: devices.length },
          reason,
        },
        tx,
      );
    });
    this.access.invalidate(targetUserId);
    await Promise.all(devices.map((d) => this.access.markDeviceRevoked(d.id)));
    await this.realtime.revokeSessions(targetUserId, reason);
    return devices.length;
  }

  /**
   * Activate or deactivate a login (US-M21-09). Administrators only; never your own account, never the last active
   * administrator (serialised by an advisory lock so two admins cannot deactivate each other at once). Deactivation
   * signs the user out everywhere.
   */
  async setUserActive(actor: AuthUser, targetUserId: string, active: boolean, reason?: string) {
    if (!actor.roles.includes('ADMIN')) throw new AppException('FORBIDDEN');
    if (actor.id === targetUserId) throw new AppException('FORBIDDEN');
    if (!active && (!reason || reason.trim().length < 5))
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'reason', code: 'REASON_REQUIRED' }],
      });
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('users.last-admin'))`;
      const user = await tx.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          status: true,
          userRoles: { select: { role: { select: { code: true } } } },
        },
      });
      if (!user) throw new AppException('NOT_FOUND');
      const to = active ? 'ACTIVE' : 'DISABLED';
      if (user.status === to) return { changed: false, status: user.status };
      if (!active && user.userRoles.some((r) => r.role.code === 'ADMIN')) {
        const others = await tx.user.count({
          where: {
            id: { not: targetUserId },
            status: 'ACTIVE',
            userRoles: { some: { role: { code: 'ADMIN' } } },
          },
        });
        if (others === 0)
          throw new AppException('INVALID_STATE_TRANSITION', {
            entity: 'User',
            action: 'deactivate',
            reason: 'LAST_ADMIN',
          });
      }
      await tx.user.update({ where: { id: targetUserId }, data: { status: to } });
      await this.audit.record(
        {
          action: active ? 'UPDATE' : 'DEACTIVATE',
          entity: 'User',
          entityId: targetUserId,
          actorId: actor.id,
          before: { status: user.status },
          after: { status: to, at: now },
          reason: active ? 'REACTIVATED' : reason,
        },
        tx,
      );
      return { changed: true, status: to };
    });
    if (!active && result.changed)
      await this.revokeAllSessions(actor, targetUserId, 'USER_DEACTIVATED');
    else this.access.invalidate(targetUserId);
    return { id: targetUserId, status: result.status };
  }
}
