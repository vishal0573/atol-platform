/**
 * Refresh token rotation with reuse detection (doc 06 section 2.1). Pure decision function.
 *
 *  - UNKNOWN : no such token                          -> 401 UNAUTHENTICATED
 *  - REVOKED : revoked (logout / admin)               -> 401 UNAUTHENTICATED
 *  - REUSED  : already rotated (or other device)      -> revoke whole family, 401 REFRESH_REUSED
 *  - RACE    : rotated within the grace window        -> 401 TOKEN_EXPIRED, family kept (client retries once)
 *  - EXPIRED : past expiry                            -> 401 TOKEN_EXPIRED
 *  - OK      : rotate
 */
export type RefreshVerdict = 'UNKNOWN' | 'REVOKED' | 'REUSED' | 'RACE' | 'EXPIRED' | 'OK';

export interface RefreshRecord {
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  /** The external device id the token was issued to (null for tokens without a device). */
  deviceId: string | null;
}

export function classifyRefresh(
  record: RefreshRecord | null,
  presentedDeviceId: string,
  now: Date,
  graceSec: number,
): RefreshVerdict {
  if (!record) return 'UNKNOWN';
  if (record.revokedAt) return 'REVOKED';
  if (record.deviceId !== null && record.deviceId !== presentedDeviceId) return 'REUSED';
  if (record.usedAt) {
    const ageSec = (now.getTime() - record.usedAt.getTime()) / 1000;
    return ageSec <= graceSec ? 'RACE' : 'REUSED';
  }
  if (record.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  return 'OK';
}
