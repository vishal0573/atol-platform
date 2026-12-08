import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, User } from '@prisma/client';
import type { Env } from '../../config/env.schema';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessService, UserWithAccess } from './access.service';
import { LoginDto, LogoutDto, RefreshDto } from './dto/auth.dto';
import { isLocked, minutesRemaining, onLoginFailure, onLoginSuccess } from './domain/lockout';
import { parseIdentifier } from './domain/identifier';
import { classifyRefresh } from './domain/refresh-token.policy';
import { PasswordService } from './password.service';
import { hashToken, IssuedTokens, TokenService } from './token.service';

export interface ClientContext {
  ip?: string;
  userAgent?: string;
}

export interface AuthResult extends IssuedTokens {
  user: UserSummary;
}

export interface UserSummary {
  id: string;
  type: User['type'];
  name: string;
  email: string | null;
  mobile: string;
  language: 'en' | 'hi';
  roles: string[];
  mustChangePassword: boolean;
}

/** `appFlavor` of the partner app (docs/architecture/11). */
const PARTNER_FLAVOR = 'partner';
/** A signed-in partner refreshes often: write the vendor activity time at most this often. */
const ACTIVITY_BUMP_MS = 3_600_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private get lockoutPolicy() {
    return {
      maxFailures: this.config.get('LOGIN_MAX_FAILURES', { infer: true }),
      lockMinutes: this.config.get('LOGIN_LOCK_MINUTES', { infer: true }),
    };
  }

  summarize(user: UserWithAccess): UserSummary {
    return {
      id: user.id,
      type: user.type,
      name: user.employee?.name ?? user.vendorContact?.name ?? user.email ?? user.mobile,
      email: user.email,
      mobile: user.mobile,
      language: user.language === 'HI' ? 'hi' : 'en',
      roles: user.userRoles.map((ur) => ur.role.code),
      mustChangePassword: user.mustChangePassword,
    };
  }

  /** Staff login with email or mobile + password (ATOL-101). */
  async login(dto: LoginDto, ctx: ClientContext): Promise<AuthResult> {
    const now = new Date();
    const id = parseIdentifier(dto.identifier);
    const found = id
      ? await this.prisma.user.findFirst({
          where: {
            type: 'STAFF',
            ...(id.kind === 'email' ? { email: id.value } : { mobile: id.value }),
          },
          select: { id: true },
        })
      : null;
    const user = found ? await this.access.loadUser(found.id) : null;

    if (!user || !user.passwordHash) {
      await this.passwords.verifyDummy(dto.password);
      await this.auditFailure(null, 'UNKNOWN_IDENTIFIER');
      throw new AppException('INVALID_CREDENTIALS');
    }

    if (isLocked(user, now)) {
      await this.auditFailure(user, 'ACCOUNT_LOCKED');
      throw new AppException('ACCOUNT_LOCKED', {
        minutes: minutesRemaining(user.lockedUntil as Date, now),
      });
    }

    const usable =
      user.status === 'ACTIVE' &&
      (user.employee ? user.employee.isActive && user.employee.status === 'ACTIVE' : true);
    const passwordOk = await this.passwords.verify(user.passwordHash, dto.password);
    if (!usable || !passwordOk) {
      if (!passwordOk) {
        const next = onLoginFailure(user, now, this.lockoutPolicy);
        await this.prisma.user.update({ where: { id: user.id }, data: next });
      }
      await this.auditFailure(user, usable ? 'BAD_PASSWORD' : 'USER_NOT_ACTIVE');
      throw new AppException('INVALID_CREDENTIALS');
    }

    if (user.twoFactorEnabled) {
      // 2FA (doc 03 /auth/2fa/verify) is not built yet: refuse rather than silently skipping a required factor.
      throw new AppException('PROVIDER_UNAVAILABLE', undefined, {
        detail: 'Two-factor login is not available yet.',
      });
    }

    const rehash = this.passwords.needsRehash(user.passwordHash)
      ? await this.passwords.hash(dto.password)
      : undefined;
    await this.prisma.user.update({
      where: { id: user.id },
      data: { ...onLoginSuccess(), lastLoginAt: now, ...(rehash ? { passwordHash: rehash } : {}) },
    });

    const device = await this.upsertDevice(user.id, dto, false);
    const result = await this.issueFor(user, device.id, ctx);
    await this.audit.record({
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      actorId: user.id,
      actorRole: user.userRoles[0]?.role.code,
      branchId: user.employee?.homeBranchId,
      after: { deviceId: dto.deviceId, platform: dto.platform, appFlavor: dto.appFlavor },
    });
    return result;
  }

  async upsertDevice(
    userId: string,
    d: { deviceId: string; platform: string; appFlavor?: string; fcmToken?: string },
    exclusive: boolean,
  ) {
    const device = await this.prisma.device.upsert({
      where: { userId_deviceId: { userId, deviceId: d.deviceId } },
      create: {
        userId,
        deviceId: d.deviceId,
        platform: d.platform as never,
        appFlavor: d.appFlavor,
        fcmToken: d.fcmToken,
      },
      update: {
        platform: d.platform as never,
        appFlavor: d.appFlavor,
        revokedAt: null,
        lastSeenAt: new Date(),
        ...(d.fcmToken ? { fcmToken: d.fcmToken } : {}),
      },
    });
    if (exclusive) {
      // Partner users keep one active device (doc 06 section 2.2): end every other session.
      const others = await this.prisma.device.findMany({
        where: { userId, id: { not: device.id }, revokedAt: null },
        select: { id: true },
      });
      if (others.length) {
        const ids = others.map((o) => o.id);
        const now = new Date();
        await this.prisma.$transaction([
          this.prisma.device.updateMany({ where: { id: { in: ids } }, data: { revokedAt: now } }),
          this.prisma.refreshToken.updateMany({
            where: { deviceId: { in: ids }, revokedAt: null },
            data: { revokedAt: now },
          }),
        ]);
        await Promise.all(ids.map((id) => this.access.markDeviceRevoked(id)));
      }
    }
    this.access.invalidate(userId);
    await this.access.clearDeviceRevoked(device.id);
    if (d.appFlavor === PARTNER_FLAVOR) await this.syncVendorApp(userId);
    return device;
  }

  /**
   * Keeps `Vendor.appStatus` / `lastActivityAt` true to the partner app (push first, matching, scorecards read them):
   * ACTIVE while a contact of the vendor has a signed-in partner-app device, back to INSTALLED when the last one signs
   * out. Never fails the sign-in: the status is derived and is corrected at the next sign-in or refresh.
   */
  async syncVendorApp(userId: string, now = new Date()): Promise<void> {
    try {
      const vendor = await this.prisma.vendor.findFirst({
        where: { vendorContacts: { some: { users: { is: { id: userId } } } } },
        select: { id: true, appStatus: true, lastActivityAt: true },
      });
      if (!vendor) return;
      const signedIn = await this.prisma.device.count({
        where: {
          revokedAt: null,
          appFlavor: PARTNER_FLAVOR,
          user: { vendorContact: { is: { vendorId: vendor.id } } },
        },
      });
      if (signedIn > 0) {
        const fresh =
          vendor.lastActivityAt &&
          now.getTime() - vendor.lastActivityAt.getTime() < ACTIVITY_BUMP_MS;
        if (vendor.appStatus === 'ACTIVE' && fresh) return;
        if (vendor.appStatus === 'ACTIVE')
          await this.prisma.vendor.update({
            where: { id: vendor.id },
            data: { lastActivityAt: now },
          });
        else
          await this.prisma.audited.vendor.update({
            where: { id: vendor.id },
            data: { appStatus: 'ACTIVE', lastActivityAt: now },
          });
      } else if (vendor.appStatus === 'ACTIVE') {
        await this.prisma.audited.vendor.update({
          where: { id: vendor.id },
          data: { appStatus: 'INSTALLED' },
        });
      }
    } catch (e) {
      this.logger.warn(`vendor app status not synced for user ${userId}: ${(e as Error).message}`);
    }
  }

  async issueFor(
    user: UserWithAccess,
    deviceRowId: string,
    ctx: ClientContext & { familyId?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<AuthResult> {
    const issued = await this.tokens.issue(
      {
        id: user.id,
        type: user.type,
        employeeId: user.employeeId,
        vendorId: user.vendorContact?.vendorId,
        roles: user.userRoles.map((ur) => ur.role.code),
      },
      { id: deviceRowId },
      ctx,
      tx,
    );
    return { ...issued, user: this.summarize(user) };
  }

  /** Rotating refresh with family reuse detection (ATOL-101). */
  async refresh(dto: RefreshDto, ctx: ClientContext): Promise<AuthResult> {
    const now = new Date();
    const hash = hashToken(dto.refreshToken);
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { device: true },
    });
    const verdict = classifyRefresh(
      record ? { ...record, deviceId: record.device?.deviceId ?? null } : null,
      dto.deviceId,
      now,
      this.config.get('REFRESH_REUSE_GRACE_SEC', { infer: true }),
    );

    switch (verdict) {
      case 'UNKNOWN':
      case 'REVOKED':
        throw new AppException('UNAUTHENTICATED');
      case 'EXPIRED':
      case 'RACE':
        throw new AppException('TOKEN_EXPIRED');
      case 'REUSED':
        await this.revokeFamily(
          (record as NonNullable<typeof record>).familyId,
          (record as NonNullable<typeof record>).userId,
          'REFRESH_REUSED',
        );
        throw new AppException('REFRESH_REUSED');
      case 'OK':
        break;
    }
    const rec = record as NonNullable<typeof record>;
    const user = await this.access.loadUser(rec.userId);
    if (!user || user.status !== 'ACTIVE' || rec.device?.revokedAt)
      throw new AppException('UNAUTHENTICATED');

    let partnerApp = false;
    const result = await this.prisma.$transaction(async (tx) => {
      // The conditional update makes rotation race-safe: only one concurrent caller consumes the token.
      const consumed = await tx.refreshToken.updateMany({
        where: { id: rec.id, usedAt: null, revokedAt: null },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) return null;
      if (rec.deviceId) {
        const device = await tx.device.update({
          where: { id: rec.deviceId },
          data: { lastSeenAt: now },
          select: { appFlavor: true },
        });
        partnerApp = device.appFlavor === PARTNER_FLAVOR;
      }
      return this.issueFor(user, rec.deviceId as string, { ...ctx, familyId: rec.familyId }, tx);
    });
    if (!result) {
      await this.revokeFamily(rec.familyId, rec.userId, 'REFRESH_REUSED');
      throw new AppException('REFRESH_REUSED');
    }
    if (partnerApp) await this.syncVendorApp(rec.userId, now);
    return result;
  }

  async revokeFamily(familyId: string, userId: string, reason: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    this.access.invalidate(userId);
    await this.audit.record({
      action: 'LOGIN_FAILED',
      entity: 'User',
      entityId: userId,
      actorId: userId,
      reason,
      after: { familyId },
    });
  }

  async logout(user: AuthUser, dto: LogoutDto): Promise<void> {
    const now = new Date();
    const revokedDeviceIds = dto.allDevices
      ? (
          await this.prisma.device.findMany({
            where: { userId: user.id, revokedAt: null },
            select: { id: true },
          })
        ).map((d) => d.id)
      : [user.deviceId];
    if (dto.allDevices) {
      await this.prisma.$transaction([
        this.prisma.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now },
        }),
        this.prisma.device.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now },
        }),
      ]);
    } else {
      let familyId: string | undefined;
      if (dto.refreshToken) {
        const rec = await this.prisma.refreshToken.findUnique({
          where: { tokenHash: hashToken(dto.refreshToken) },
        });
        if (rec && rec.userId === user.id) familyId = rec.familyId;
      }
      await this.prisma.$transaction([
        this.prisma.refreshToken.updateMany({
          where: {
            userId: user.id,
            revokedAt: null,
            ...(familyId ? { familyId } : { deviceId: user.deviceId }),
          },
          data: { revokedAt: now },
        }),
        this.prisma.device.updateMany({
          where: { id: user.deviceId, userId: user.id },
          data: { revokedAt: now },
        }),
      ]);
    }
    this.access.invalidate(user.id);
    await Promise.all(revokedDeviceIds.map((id) => this.access.markDeviceRevoked(id)));
    if (user.type === 'VENDOR') await this.syncVendorApp(user.id, now);
    await this.audit.record({
      action: 'LOGOUT',
      entity: 'User',
      entityId: user.id,
      actorId: user.id,
      after: { allDevices: !!dto.allDevices },
    });
  }

  private async auditFailure(user: UserWithAccess | null, reason: string): Promise<void> {
    await this.audit.record({
      action: 'LOGIN_FAILED',
      entity: 'User',
      entityId: user?.id ?? null,
      actorId: user?.id ?? null,
      reason,
    });
  }
}
