import type { Request, Response } from 'express';

/** Refresh-token cookie for the web portal and desktop shell (docs/architecture/03-api-spec.md s6.1). */
export const REFRESH_COOKIE = 'atol_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

/** Web clients send `X-Client: web`; they get the refresh token only as an httpOnly cookie, never in the body. */
export const isWebClient = (req: Request): boolean =>
  String(req.headers['x-client'] ?? '').toLowerCase() === 'web';

const cookieOptions = (secure: boolean) =>
  ({ httpOnly: true, secure, sameSite: 'strict', path: REFRESH_COOKIE_PATH }) as const;

export function readRefreshCookie(req: Request): string | undefined {
  const v = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  return typeof v === 'string' && v.length > 0 && v.length <= 200 ? v : undefined;
}

export function setRefreshCookie(
  res: Response,
  token: string,
  maxAgeMs: number,
  secure: boolean,
): void {
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions(secure), maxAge: maxAgeMs });
}

export function clearRefreshCookie(res: Response, secure: boolean): void {
  res.clearCookie(REFRESH_COOKIE, cookieOptions(secure));
}
