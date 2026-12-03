import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Env } from '../../config/env.schema';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { AccessService } from './access.service';

export interface JwtPayload {
  sub: string;
  typ: 'STAFF' | 'VENDOR';
  did: string;
  roles: string[];
}

/** Resolves signing material: RS256 key files when configured (JWT_PUBLIC_KEY_PATH), else HS256 JWT_SECRET. */
export function jwtKeyMaterial(config: ConfigService<Env, true>): {
  algorithm: 'HS256' | 'RS256';
  signKey: string;
  verifyKey: string;
} {
  const priv = config.get('JWT_PRIVATE_KEY_PATH', { infer: true });
  const pub = config.get('JWT_PUBLIC_KEY_PATH', { infer: true });
  if (priv && pub)
    return {
      algorithm: 'RS256',
      signKey: readFileSync(priv, 'utf8'),
      verifyKey: readFileSync(pub, 'utf8'),
    };
  const secret = config.get('JWT_SECRET', { infer: true }) as string;
  return { algorithm: 'HS256', signKey: secret, verifyKey: secret };
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService<Env, true>,
    private readonly access: AccessService,
  ) {
    const keys = jwtKeyMaterial(config);
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: keys.verifyKey,
      algorithms: [keys.algorithm],
      ignoreExpiration: false,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (await this.access.isDeviceRevoked(payload.did)) throw new AppException('DEVICE_REVOKED');
    const principal = await this.access.getPrincipal(payload.sub, payload.did);
    if (!principal) throw new AppException('UNAUTHENTICATED');
    return principal;
  }
}
