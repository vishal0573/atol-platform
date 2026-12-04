import { createHmac, timingSafeEqual } from 'node:crypto';

/** What a signed download link grants: one document file, to one user, until `exp` (epoch seconds). */
export interface SignedClaims {
  /** document id */
  d: string;
  /** file id */
  f: string;
  /** principal the link was issued to (audit only; the link itself is the credential, it is short lived) */
  u: string;
  exp: number;
  /** what `d` is: absent = a Document; 'ENQ' = an Enquiry whose attachment `f` is granted */
  k?: 'ENQ';
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

function mac(key: string, body: string): Buffer {
  return createHmac('sha256', key).update(body).digest();
}

/** `<base64url(claims)>.<base64url(hmac-sha256)>`: opaque to clients, not decodable into anything secret. */
export function signClaims(claims: SignedClaims, key: string): string {
  const body = b64(JSON.stringify(claims));
  return `${body}.${b64(mac(key, body))}`;
}

export type VerifyResult =
  | { ok: true; claims: SignedClaims }
  | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' };

/** Constant-time signature compare, then expiry. Any failure is the same SIGNED_URL_INVALID to the client. */
export function verifyToken(token: string, key: string, nowMs: number = Date.now()): VerifyResult {
  if (token.length > 1000) return { ok: false, reason: 'MALFORMED' };
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'MALFORMED' };
  const given = Buffer.from(parts[1], 'base64url');
  const expected = mac(key, parts[0]);
  // lengths are public (fixed 32 bytes); timingSafeEqual throws on a mismatch so check first
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return { ok: false, reason: 'BAD_SIGNATURE' };
  let claims: SignedClaims;
  try {
    claims = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as SignedClaims;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (
    typeof claims.d !== 'string' ||
    typeof claims.f !== 'string' ||
    typeof claims.u !== 'string' ||
    typeof claims.exp !== 'number' ||
    (claims.k !== undefined && claims.k !== 'ENQ')
  )
    return { ok: false, reason: 'MALFORMED' };
  if (claims.exp * 1000 <= nowMs) return { ok: false, reason: 'EXPIRED' };
  return { ok: true, claims };
}
