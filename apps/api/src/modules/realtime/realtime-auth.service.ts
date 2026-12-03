import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { AccessService } from '../auth/access.service';
import { JwtPayload, jwtKeyMaterial } from '../auth/jwt.strategy';

export interface HandshakeLike {
  auth?: Record<string, unknown>;
}

/**
 * Socket handshake authentication (ATOL-104, doc 03 section 7): same checks as the REST JWT strategy
 * (signature, expiry, device not revoked, user active) plus an optional `deviceId` match.
 */
@Injectable()
export class RealtimeAuthService {
  private readonly algorithms: ['HS256' | 'RS256'];

  constructor(
    private readonly jwt: JwtService,
    private readonly access: AccessService,
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.algorithms = [jwtKeyMaterial(config).algorithm];
  }

  async authenticate(handshake: HandshakeLike): Promise<AuthUser> {
    const token = handshake.auth?.['token'];
    if (typeof token !== 'string' || !token || token.length > 4000) {
      throw new AppException('UNAUTHENTICATED');
    }
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token, { algorithms: this.algorithms });
    } catch (err) {
      if ((err as { name?: string }).name === 'TokenExpiredError')
        throw new AppException('TOKEN_EXPIRED');
      throw new AppException('UNAUTHENTICATED');
    }
    if (typeof payload.sub !== 'string' || typeof payload.did !== 'string') {
      throw new AppException('UNAUTHENTICATED');
    }
    if (await this.access.isDeviceRevoked(payload.did)) throw new AppException('DEVICE_REVOKED');
    const principal = await this.access.getPrincipal(payload.sub, payload.did);
    if (!principal) throw new AppException('UNAUTHENTICATED');

    const claimedDevice = handshake.auth?.['deviceId'];
    if (claimedDevice !== undefined) {
      const device = await this.prisma.device.findFirst({
        where: { id: payload.did, userId: payload.sub },
        select: { deviceId: true },
      });
      if (typeof claimedDevice !== 'string' || device?.deviceId !== claimedDevice) {
        throw new AppException('DEVICE_REVOKED');
      }
    }
    return principal;
  }
}
