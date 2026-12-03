import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../../common/exceptions/app.exception';
import { RedisService } from '../../common/redis/redis.service';
import { LegacyAccessLogService } from './legacy-access-log.service';
import { LegacyConfig } from './legacy.config';

export const clientIp = (req: Request): string =>
  (req.ip ?? req.socket?.remoteAddress ?? '').replace(/^::ffff:/, '');

/** Constant-time compare of two hex digests of equal length. */
export function sameDigest(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Guard of every `/integration/legacy/*` route that the legacy system calls (doc 06 section 1): integration on, rate limit,
 * IP allow-list, then the `X-Api-Key` compared in constant time with the stored sha256. Rejections are logged (kind AUTH).
 * The routes are `@Public()` for the user JWT; this guard is their only gate.
 */
@Injectable()
export class LegacyKeyGuard implements CanActivate {
  private readonly local = new Map<string, { minute: number; n: number }>();

  constructor(
    private readonly cfg: LegacyConfig,
    private readonly redis: RedisService,
    private readonly logs: LegacyAccessLogService,
  ) {}

  /** Calls from this IP in the current minute. Redis is shared by all API instances; if it fails, a local counter still limits this one. */
  private async hit(ip: string): Promise<number> {
    const minute = Math.floor(Date.now() / 60_000);
    try {
      const key = `legacy:rl:${ip}:${minute}`;
      const n = await this.redis.cache.incr(key);
      if (n === 1) await this.redis.cache.expire(key, 70);
      return n;
    } catch {
      const cur = this.local.get(ip);
      const n = cur && cur.minute === minute ? cur.n + 1 : 1;
      this.local.set(ip, { minute, n });
      return n;
    }
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const ip = clientIp(req);
    const requestId = String(req.headers['x-request-id'] ?? '');
    const refuse = async (
      reason: string,
      code: 'UNAUTHENTICATED' | 'RATE_LIMITED' | 'NOT_FOUND',
    ) => {
      await this.logs.write({ kind: 'AUTH', outcome: 'REJECTED', reason, ip, requestId });
      throw new AppException(code);
    };

    // an integration that is off does not exist (no hint to scanners)
    if (!this.cfg.enabled) return refuse('DISABLED', 'NOT_FOUND');

    const n = await this.hit(ip);
    if (n > this.cfg.ratePerMin) return refuse('RATE_LIMITED', 'RATE_LIMITED');

    const allowed = this.cfg.allowedIps;
    if (allowed.length && !allowed.includes(ip)) return refuse('IP_NOT_ALLOWED', 'UNAUTHENTICATED');

    const stored = this.cfg.apiKeyHash;
    const header = req.headers['x-api-key'];
    const presented = Array.isArray(header) ? header[0] : header;
    if (!stored || !presented) return refuse('UNAUTHENTICATED', 'UNAUTHENTICATED');
    const digest = createHash('sha256').update(presented).digest('hex');
    if (!sameDigest(digest, stored)) return refuse('UNAUTHENTICATED', 'UNAUTHENTICATED');
    return true;
  }
}
