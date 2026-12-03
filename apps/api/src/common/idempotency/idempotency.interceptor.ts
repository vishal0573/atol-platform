import { createHash } from 'node:crypto';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  RequestMethod,
} from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { from, Observable, of } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import stringify from 'safe-stable-stringify';
import type { AuthUser } from '../auth-user';
import { AppException } from '../exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { IDEMPOTENCY_REQUIRED_KEY, IDEMPOTENCY_SKIP_KEY } from './idempotency.decorators';

export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const KEY_FORMAT = /^[A-Za-z0-9_-]{8,100}$/;
/** A first call that never stored a response (crash) stops blocking retries after this long. */
const STALE_IN_PROGRESS_MS = 2 * 60 * 1000;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** sha256 of method + path + canonical (key-sorted) body (doc 03 section 5). */
export function requestHash(method: string, path: string, body: unknown): string {
  return createHash('sha256')
    .update(`${method.toUpperCase()}\n${path}\n${stringify(body ?? null) ?? 'null'}`)
    .digest('hex');
}

type Begin = { kind: 'run'; id: string } | { kind: 'replay'; status: number; body: unknown };

/**
 * Idempotency-Key handling (ATOL-103, doc 03 section 5), global. First call inserts the (scope, key) row (the unique
 * index decides races), runs the handler and stores the response; the same key + same hash replays it with
 * `Idempotent-Replay: true`; a different hash is 422 IDEMPOTENCY_KEY_REUSED; a still-running first call is
 * 409 IDEMPOTENCY_IN_PROGRESS with `Retry-After: 1`. Failed calls release the key so the client can retry.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IDEMPOTENCY_SKIP_KEY, targets)) {
      return next.handle();
    }
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthUser }>();
    const res = http.getResponse<Response>();
    if (SAFE_METHODS.has(req.method)) return next.handle();

    const required = !!this.reflector.getAllAndOverride<boolean>(IDEMPOTENCY_REQUIRED_KEY, targets);
    const raw = req.headers['idempotency-key'];
    const key = (Array.isArray(raw) ? raw[0] : raw)?.trim();
    if (!key) {
      if (required) throw new AppException('IDEMPOTENCY_KEY_REQUIRED');
      return next.handle();
    }
    if (!KEY_FORMAT.test(key)) {
      throw new AppException('INVALID_QUERY', undefined, {
        errors: [{ field: 'Idempotency-Key', code: 'INVALID_FORMAT' }],
      });
    }

    const scope = (req.user?.id ?? `public:${req.ip ?? 'unknown'}`).slice(0, 60);
    const path = req.originalUrl ?? req.url;
    const hash = requestHash(req.method, path, req.body);
    const successStatus = this.successStatus(context);

    return from(this.begin(scope, key, req.method, path, hash)).pipe(
      mergeMap((state) => {
        if (state.kind === 'replay') {
          res.setHeader('Idempotent-Replay', 'true');
          res.status(state.status);
          return of(state.body ?? undefined);
        }
        return next.handle().pipe(
          mergeMap(async (body) => {
            await this.prisma.idempotencyKey.update({
              where: { id: state.id },
              data: {
                responseStatus: successStatus,
                responseBody:
                  body === undefined
                    ? Prisma.JsonNull
                    : (JSON.parse(JSON.stringify(body)) as Prisma.InputJsonValue),
              },
            });
            return body;
          }),
          catchError((err: unknown) =>
            from(this.prisma.idempotencyKey.deleteMany({ where: { id: state.id } })).pipe(
              mergeMap(() => {
                throw err;
              }),
            ),
          ),
        );
      }),
    );
  }

  private successStatus(context: ExecutionContext): number {
    const handler = context.getHandler();
    const explicit = Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined;
    if (explicit) return explicit;
    const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
    return method === RequestMethod.POST ? 201 : 200;
  }

  private async begin(
    scope: string,
    key: string,
    method: string,
    path: string,
    hash: string,
  ): Promise<Begin> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const row = await this.prisma.idempotencyKey.create({
          data: {
            scope,
            key,
            method: method.slice(0, 8),
            path: path.slice(0, 200),
            requestHash: hash,
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
          },
        });
        return { kind: 'run', id: row.id };
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002')
          throw err;
      }
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: { scope_key: { scope, key } },
      });
      if (!existing) continue;
      const now = Date.now();
      const expired = existing.expiresAt.getTime() <= now;
      const stale =
        existing.responseStatus === null &&
        now - existing.createdAt.getTime() > STALE_IN_PROGRESS_MS;
      if (expired || stale) {
        await this.prisma.idempotencyKey.deleteMany({ where: { id: existing.id } });
        continue;
      }
      if (existing.requestHash !== hash) throw new AppException('IDEMPOTENCY_KEY_REUSED');
      if (existing.responseStatus === null) {
        throw new AppException('IDEMPOTENCY_IN_PROGRESS', undefined, {
          headers: { 'Retry-After': '1' },
        });
      }
      return { kind: 'replay', status: existing.responseStatus, body: existing.responseBody };
    }
    throw new AppException('IDEMPOTENCY_IN_PROGRESS', undefined, {
      headers: { 'Retry-After': '1' },
    });
  }
}
