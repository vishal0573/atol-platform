import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessService } from './access.service';
import { AuthResult, AuthService, ClientContext } from './auth.service';
import { OtpRequestDto, OtpVerifyDto } from './dto/auth.dto';
import { normalizeMobile } from './domain/identifier';
import { dispatchOtp, otpBypassAllowed, SmsSender } from './sms-sender';

export interface OtpRequestResult {
  challengeId: string;
  resendAfterSec: number;
  expiresInSec: number;
}

/** Partner OTP login (ATOL-102): 6 digits, 5 min, 5 attempts, 3 requests per hour, generic responses. */
@Injectable()
export class OtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly sms: SmsSender,
    private readonly auth: AuthService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  hmac(challengeId: string, code: string): string {
    const key = this.config.get('TOKEN_HMAC_KEY', { infer: true });
    return createHmac('sha256', key).update(`${challengeId}:${code}`).digest('hex');
  }

  /**
   * Always answers 200 with a challenge, whether or not the number belongs to an active partner (no account
   * enumeration). Unknown numbers get a real, throttled challenge row that can never verify.
   */
  async request(dto: OtpRequestDto, ctx: ClientContext): Promise<OtpRequestResult> {
    const mobile = normalizeMobile(dto.mobile);
    if (!mobile) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'mobile', code: 'INVALID_FORMAT' }],
      });
    }
    const now = new Date();
    const perHour = this.config.get('OTP_RESENDS_PER_HOUR', { infer: true });
    const recent = await this.prisma.otpChallenge.count({
      where: { mobile, purpose: 'LOGIN', createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
    });
    if (recent >= perHour) {
      throw new AppException('OTP_THROTTLED', undefined, { headers: { 'Retry-After': '3600' } });
    }

    const user = await this.prisma.user.findFirst({
      where: {
        type: 'VENDOR',
        mobile,
        status: 'ACTIVE',
        vendorContact: {
          isActive: true,
          vendor: { isActive: true, status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
        },
      },
      select: { id: true },
    });

    const challengeId = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = this.config.get('OTP_TTL_SEC', { infer: true });
    await this.prisma.$transaction([
      // only the newest challenge for a number can be verified
      this.prisma.otpChallenge.updateMany({
        where: { mobile, purpose: 'LOGIN', consumedAt: null },
        data: { consumedAt: now },
      }),
      this.prisma.otpChallenge.create({
        data: {
          id: challengeId,
          userId: user?.id ?? null,
          mobile,
          purpose: 'LOGIN',
          channel: 'SMS',
          codeHash: this.hmac(challengeId, code),
          expiresAt: new Date(now.getTime() + ttl * 1000),
          maxAttempts: this.config.get('OTP_MAX_ATTEMPTS', { infer: true }),
          ip: ctx.ip?.slice(0, 45),
        },
      }),
    ]);
    if (user) dispatchOtp(this.sms, mobile, code);

    return {
      challengeId,
      resendAfterSec: this.config.get('OTP_RESEND_AFTER_SEC', { infer: true }),
      expiresInSec: ttl,
    };
  }

  async verify(dto: OtpVerifyDto, ctx: ClientContext): Promise<AuthResult> {
    const now = new Date();
    const challenge = await this.prisma.otpChallenge.findUnique({ where: { id: dto.challengeId } });
    if (!challenge || challenge.purpose !== 'LOGIN' || challenge.consumedAt)
      throw new AppException('OTP_INVALID');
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
    const expected = Buffer.from(this.hmac(challenge.id, dto.code));
    const actual = Buffer.from(challenge.codeHash);
    const codeOk = expected.length === actual.length && timingSafeEqual(expected, actual);

    if (!(codeOk || bypassOk) || !challenge.userId) {
      await this.audit.record({
        action: 'LOGIN_FAILED',
        entity: 'User',
        entityId: challenge.userId,
        actorId: challenge.userId,
        reason: 'OTP_INVALID',
      });
      throw new AppException('OTP_INVALID');
    }

    const consumed = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) throw new AppException('OTP_INVALID');

    const user = await this.access.loadUser(challenge.userId);
    if (!user || user.status !== 'ACTIVE' || user.type !== 'VENDOR')
      throw new AppException('OTP_INVALID');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
    const device = await this.auth.upsertDevice(user.id, dto, true);
    const result = await this.auth.issueFor(user, device.id, ctx);
    await this.audit.record({
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      actorId: user.id,
      after: {
        deviceId: dto.deviceId,
        platform: dto.platform,
        appFlavor: dto.appFlavor,
        method: 'OTP',
      },
    });
    return result;
  }
}
