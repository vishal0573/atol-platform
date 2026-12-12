import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, User } from '@prisma/client';
import type { Env } from '../../config/env.schema';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessService, UserWithAccess } from './access.service';
import { LoginDto, LogoutDto, RefreshDto } from './dto/auth.dto';
import { isLocked, minutesRemaining, onLoginSuccess } from './domain/lockout';
import { parseIdentifier } from './domain/identifier';
import { classifyRefresh } from './domain/refresh-token.policy';
import { PasswordService } from './password.service';
import { PARTNER_FLAVOR, VendorAppStatusService } from './vendor-app-status.service';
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

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly vendorApp: VendorAppStatusService,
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
        await this.recordFailedLogin(user, now);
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
    if (d.appFlavor === PARTNER_FLAVOR) await this.vendorApp.sync(userId);
    return device;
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
  async refresh(
    dto: RefreshDto & { refreshToken: string },
    ctx: ClientContext,
  ): Promise<AuthResult> {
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
    if (partnerApp) await this.vendorApp.sync(rec.userId, now);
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
    if (user.type === 'VENDOR') await this.vendorApp.sync(user.id, now);
    await this.audit.record({
      action: 'LOGOUT',
      entity: 'User',
      entityId: user.id,
      actorId: user.id,
      after: { allDevices: !!dto.allDevices },
    });
  }

  /**
   * Re-check the signed-in staff member's own password before a sensitive action (revealing a stored secret). Same verifier and
   * lockout counter as login: a wrong password counts as a failed login and a locked account is refused.
   */
  async reauthenticate(userId: string, password: string): Promise<void> {
    const now = new Date();
    const user = await this.access.loadUser(userId);
    if (!user || user.type !== 'STAFF' || !user.passwordHash || user.status !== 'ACTIVE') {
      throw new AppException('FORBIDDEN');
    }
    if (isLocked(user, now)) {
      await this.auditFailure(user, 'ACCOUNT_LOCKED');
      throw new AppException('ACCOUNT_LOCKED', {
        minutes: minutesRemaining(user.lockedUntil as Date, now),
      });
    }
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      await this.recordFailedLogin(user, now);
      await this.auditFailure(user, 'REAUTH_BAD_PASSWORD');
      throw new AppException('REAUTH_FAILED');
    }
  }

  /** Atomic failed-attempt counter: concurrent bad passwords cannot overwrite each other's increment. */
  private async recordFailedLogin(user: UserWithAccess, now: Date): Promise<void> {
    const policy = this.lockoutPolicy;
    const expired = user.lockedUntil !== null && user.lockedUntil.getTime() <= now.getTime();
    // an expired lock starts a fresh count (set, not incremented); otherwise increment atomically in the database
    const { failedLogins } = await this.prisma.user.update({
      where: { id: user.id },
      data: expired ? { failedLogins: 1, lockedUntil: null } : { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    });
    if (failedLogins >= policy.maxFailures) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { lockedUntil: new Date(now.getTime() + policy.lockMinutes * 60_000) },
      });
    }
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
