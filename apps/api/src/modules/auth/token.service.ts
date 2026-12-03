import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Device, Prisma, User } from '@prisma/client';
import ms from 'ms';
import type { Env } from '../../config/env.schema';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface IssueContext {
  ip?: string;
  userAgent?: string;
  /** Continue an existing rotation family; otherwise a new family starts. */
  familyId?: string;
}

export const hashToken = (raw: string): string => createHash('sha256').update(raw).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {}

  accessTtlSec(): number {
    return Math.floor(
      ms(this.config.get('JWT_ACCESS_TTL', { infer: true }) as ms.StringValue) / 1000,
    );
  }

  refreshTtlMs(type: User['type']): number {
    const key = type === 'VENDOR' ? 'JWT_REFRESH_TTL_VENDOR' : 'JWT_REFRESH_TTL_STAFF';
    return ms(this.config.get(key, { infer: true }) as ms.StringValue);
  }

  /** Creates the access JWT and a new opaque refresh token (sha256 stored). Must run inside `tx` when rotating. */
  async issue(
    user: Pick<User, 'id' | 'type' | 'employeeId'> & { vendorId?: string; roles: string[] },
    device: Pick<Device, 'id'>,
    ctx: IssueContext = {},
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<IssuedTokens> {
    const raw = randomBytes(32).toString('base64url');
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        deviceId: device.id,
        familyId: ctx.familyId ?? randomUUID(),
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + this.refreshTtlMs(user.type)),
        ip: ctx.ip?.slice(0, 45),
        userAgent: ctx.userAgent?.slice(0, 200),
      },
    });
    const expiresIn = this.accessTtlSec();
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        typ: user.type,
        empId: user.employeeId ?? undefined,
        vendorId: user.vendorId,
        roles: user.roles,
        did: device.id,
      },
      { expiresIn, jwtid: randomUUID() },
    );
    return { accessToken, refreshToken: raw, expiresIn };
  }
}
