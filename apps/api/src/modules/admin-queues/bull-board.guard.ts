import type { JwtService } from '@nestjs/jwt';
import type { NextFunction, Request, Response } from 'express';
import type { AccessService } from '../auth/access.service';

export const BULL_BOARD_PERMISSION = 'config.manage';
export const BULL_BOARD_COOKIE = 'atol_bb';
export const BULL_BOARD_BASE = '/api/v1/admin/queues';
const COOKIE = BULL_BOARD_COOKIE;

interface Deps {
  jwt: JwtService;
  /** Accepted JWT algorithms (same as the REST and socket auth), never the token's own header choice. */
  algorithms: ['HS256' | 'RS256'];
  access: AccessService;
  allowIps: string[];
  secureCookie: boolean;
}

function problem(res: Response, status: 401 | 403, code: string): void {
  res
    .status(status)
    .type('application/problem+json')
    .json({ type: `https://atol.example/errors/${code.toLowerCase()}`, title: code, status, code });
}

function cookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/**
 * Express middleware for Bull Board: denies by default. Token from `Authorization: Bearer` or the `atol_bb` cookie (set
 * by `POST /admin/queues/session`; tokens are never accepted in the URL). The principal must be a STAFF user with
 * `config.manage` on a live device.
 */
export function bullBoardGuard(deps: Deps) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (deps.allowIps.length && !deps.allowIps.includes(req.ip ?? ''))
        return problem(res, 403, 'FORBIDDEN');
      const header = req.headers.authorization;
      const token = header?.startsWith('Bearer ') ? header.slice(7) : cookie(req, COOKIE);
      if (!token) return problem(res, 401, 'UNAUTHENTICATED');
      const payload = await deps.jwt.verifyAsync<{ sub: string; did: string }>(token, {
        algorithms: deps.algorithms,
      });
      if (await deps.access.isDeviceRevoked(payload.did))
        return problem(res, 401, 'DEVICE_REVOKED');
      const user = await deps.access.getPrincipal(payload.sub, payload.did);
      if (!user) return problem(res, 401, 'UNAUTHENTICATED');
      if (user.type !== 'STAFF' || !user.permissions.has(BULL_BOARD_PERMISSION))
        return problem(res, 403, 'FORBIDDEN');
      next();
    } catch {
      problem(res, 401, 'UNAUTHENTICATED');
    }
  };
}
