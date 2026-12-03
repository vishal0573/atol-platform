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
}
