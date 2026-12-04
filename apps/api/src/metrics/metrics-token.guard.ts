import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { AppException } from '../common/exceptions/app.exception';
import type { Env } from '../config/env.schema';

const digest = (v: string): Buffer => createHash('sha256').update(v).digest();

/**
 * Guard of `/metrics` (it is `@Public()`, so the normal JWT guard does not run). Needs `Authorization: Bearer <METRICS_TOKEN>`.
 * Fails closed: with no token configured every request is refused. With METRICS_ENABLED=false the route answers 404.
 * A user access token never opens it, and the token is compared in constant time.
 */
@Injectable()
export class MetricsTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.config.get('METRICS_ENABLED', { infer: true })) throw new NotFoundException();
    const expected = this.config.get('METRICS_TOKEN', { infer: true }) as string | undefined;
    const header = context.switchToHttp().getRequest<Request>().headers.authorization;
    const match = /^Bearer (.+)$/.exec(header ?? '');
    if (!expected || !match?.[1] || !timingSafeEqual(digest(match[1]), digest(expected))) {
      throw new AppException('UNAUTHENTICATED');
    }
    return true;
  }
}
