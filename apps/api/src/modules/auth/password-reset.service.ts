import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from './access.service';
import type { ClientContext } from './auth.service';
import { parseIdentifier } from './domain/identifier';
import { isLocked } from './domain/lockout';
import type { AuthUser } from '../../common/auth-user';
import { ChangePasswordDto, PasswordForgotDto, PasswordResetDto } from './dto/auth.dto';
import { OtpRequestResult, OtpService } from './otp.service';
import { PasswordService } from './password.service';
import { dispatchOtp, otpBypassAllowed, SmsSender } from './sms-sender';

/**
 * Roles that need a second factor (doc 06 s2: MD, Directors, CFO, administrators). There is no role flag in the schema
 * yet, so the set is listed here. Their accounts cannot self-reset by mobile OTP alone (D-86): an administrator resets access.
 */
export const REQUIRES_2FA_ROLES = ['MD', 'DIRECTOR', 'CMO', 'CFO', 'ADMIN'];

/**
 * Staff self-service password reset by OTP (D-86, M12). The OTP goes to the staff user's registered mobile.
 * `forgot` answers the same 200 shape for every identifier (unknown, vendor, inactive, locked): an unmatched
 * identifier still gets a real, throttled challenge row that can never verify.
 */
@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly sms: SmsSender,
    private readonly otp: OtpService,
    private readonly passwords: PasswordService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Staff only: partner (VENDOR) users never match, even on the same mobile number. */
  private async findStaff(identifier: string) {
    const id = parseIdentifier(identifier);
    if (!id) return { id, user: null };
    const user = await this.prisma.user.findFirst({
      where: {
        type: 'STAFF',
        ...(id.kind === 'email' ? { email: id.value } : { mobile: id.value }),
      },
      select: {
        id: true,
        mobile: true,
        status: true,
        lockedUntil: true,
        twoFactorEnabled: true,
        userRoles: { select: { role: { select: { code: true } } } },
        employee: { select: { isActive: true, status: true } },
      },
    });
    return { id, user };
  }

  /** Challenge key (the otp_challenges.mobile column): the account's mobile, else a stable stand-in. */
  private keyFor(
    identifier: string,
    id: ReturnType<typeof parseIdentifier>,
    user: { mobile: string } | null,
  ): string {
    if (user) return user.mobile;
    if (id?.kind === 'mobile') return id.value;
    return `x${createHash('sha256').update(identifier.trim().toLowerCase()).digest('hex').slice(0, 14)}`;
  }

  private eligible(
    user: {
      status: string;
      lockedUntil: Date | null;
      twoFactorEnabled: boolean;
      userRoles: { role: { code: string } }[];
      employee: { isActive: boolean; status: string } | null;
    } | null,
    now: Date,
  ): boolean {
    if (!user || user.status !== 'ACTIVE' || isLocked(user, now)) return false;
    if (
      user.twoFactorEnabled ||
      user.userRoles.some((r) => REQUIRES_2FA_ROLES.includes(r.role.code))
    )
      return false; // second-factor accounts reset through an administrator
    return user.employee ? user.employee.isActive && user.employee.status === 'ACTIVE' : true;
  }

  async forgot(dto: PasswordForgotDto, ctx: ClientContext): Promise<OtpRequestResult> {
    const now = new Date();
    const { id, user } = await this.findStaff(dto.identifier);
    const key = this.keyFor(dto.identifier, id, user);
    const perHour = this.config.get('OTP_RESENDS_PER_HOUR', { infer: true });
    const recent = await this.prisma.otpChallenge.count({
      where: {
        mobile: key,
        purpose: 'PASSWORD_RESET',
        createdAt: { gte: new Date(now.getTime() - 3_600_000) },
      },
    });
    if (recent >= perHour) {
      throw new AppException('OTP_THROTTLED', undefined, { headers: { 'Retry-After': '3600' } });
    }

    const target = user && this.eligible(user, now) ? user : null;
    const challengeId = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = this.config.get('OTP_TTL_SEC', { infer: true });
    await this.prisma.$transaction([
      // only the newest challenge for an account can be used
      this.prisma.otpChallenge.updateMany({
        where: { mobile: key, purpose: 'PASSWORD_RESET', consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.otpChallenge.create({
        data: {
          id: challengeId,
          userId: target?.id ?? null,
          mobile: key,
          purpose: 'PASSWORD_RESET',
          channel: 'SMS',
          codeHash: this.otp.hmac(challengeId, code),
          expiresAt: new Date(now.getTime() + ttl * 1000),
          maxAttempts: this.config.get('OTP_MAX_ATTEMPTS', { infer: true }),
          ip: ctx.ip?.slice(0, 45),
        },
      }),
    ]);
    if (target) dispatchOtp(this.sms, target.mobile, code, 'PASSWORD_RESET');
    // One audit row either way, so a known account does not answer slower than an unknown one (D-102). The row for
    // an unmatched identifier names no account and holds no identifier.
    await this.audit.record({
      action: 'UPDATE',
      entity: 'User',
      entityId: target?.id ?? null,
      actorId: target?.id ?? null,
      reason: target ? 'PASSWORD_RESET_REQUESTED' : 'PASSWORD_RESET_REQUESTED_NO_MATCH',
      after: { challengeId },
    });
    return {
      challengeId,
      resendAfterSec: this.config.get('OTP_RESEND_AFTER_SEC', { infer: true }),
      expiresInSec: ttl,
    };
  }

  async reset(dto: PasswordResetDto, ctx: ClientContext): Promise<void> {
    void ctx;
    const now = new Date();
    const { id, user } = await this.findStaff(dto.identifier);
    const key = this.keyFor(dto.identifier, id, user);
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { mobile: key, purpose: 'PASSWORD_RESET', consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) {
      await this.passwords.verifyDummy(dto.newPassword);
      throw new AppException('OTP_INVALID');
    }
    if (challenge.expiresAt.getTime() <= now.getTime()) throw new AppException('OTP_EXPIRED');

    // Count the attempt atomically before comparing: the (max+1)th attempt is blocked even with the right code.
    const counted = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null, attempts: { lt: challenge.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count !== 1) throw new AppException('OTP_THROTTLED');

    const bypass = this.config.get('OTP_DEV_BYPASS', { infer: true });
    const bypassOk =
      !!bypass &&
      otpBypassAllowed(this.config.get('NODE_ENV', { infer: true })) &&
      dto.code === bypass;
    const expected = Buffer.from(this.otp.hmac(challenge.id, dto.code));
    const actual = Buffer.from(challenge.codeHash);
    const codeOk = expected.length === actual.length && timingSafeEqual(expected, actual);

    if (
      !(codeOk || bypassOk) ||
      !user ||
      challenge.userId !== user.id ||
      !this.eligible(user, now)
    ) {
      await this.passwords.verifyDummy(dto.newPassword);
      if (challenge.userId) {
        await this.audit.record({
          action: 'LOGIN_FAILED',
          entity: 'User',
          entityId: challenge.userId,
          actorId: challenge.userId,
          reason: 'PASSWORD_RESET_OTP_INVALID',
        });
      }
      throw new AppException('OTP_INVALID');
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);
    const devices = await this.prisma.device.findMany({
      where: { userId: user.id, revokedAt: null },
      select: { id: true },
    });
    const done = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.otpChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return false;
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLogins: 0, lockedUntil: null, mustChangePassword: false },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.device.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'User',
          entityId: user.id,
          actorId: user.id,
          reason: 'PASSWORD_RESET',
          after: { sessionsRevoked: devices.length },
        },
        tx,
      );
      return true;
    });
    if (!done) throw new AppException('OTP_INVALID');

    this.access.invalidate(user.id);
    await Promise.all(devices.map((d) => this.access.markDeviceRevoked(d.id)));
    await this.notifications.notify(
      { userIds: [user.id] },
      {
        type: 'password.changed',
        titleKey: 'notif.password.changed.title',
        bodyKey: 'notif.password.changed.body',
        severity: 'WARN',
        dedupeKey: `pwd:${user.id}`,
      },
    );
  }

  /**
   * Signed-in change of the own password (also replaces an administrator's temporary password). The current password
   * must match, `mustChangePassword` clears, every other device is signed out; the calling device stays.
   */
  async change(user: AuthUser, dto: ChangePasswordDto): Promise<void> {
    const row = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, passwordHash: true, status: true },
    });
    if (!row || row.status !== 'ACTIVE' || !row.passwordHash) throw new AppException('FORBIDDEN');
    if (!(await this.passwords.verify(row.passwordHash, dto.currentPassword)))
      throw new AppException('INVALID_CREDENTIALS');
    if (dto.newPassword === dto.currentPassword)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'newPassword', code: 'SAME_VALUE' }],
      });
    const passwordHash = await this.passwords.hash(dto.newPassword);
    const now = new Date();
    const others = await this.prisma.device.findMany({
      where: { userId: user.id, revokedAt: null, id: { not: user.deviceId } },
      select: { id: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false },
      });
      await tx.device.updateMany({
        where: { id: { in: others.map((d) => d.id) } },
        data: { revokedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null, deviceId: { in: others.map((d) => d.id) } },
        data: { revokedAt: now },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'User',
          entityId: user.id,
          actorId: user.id,
          reason: 'PASSWORD_CHANGED',
          after: { otherSessionsRevoked: others.length },
        },
        tx,
      );
    });
    this.access.invalidate(user.id);
    await Promise.all(others.map((d) => this.access.markDeviceRevoked(d.id)));
  }
}
