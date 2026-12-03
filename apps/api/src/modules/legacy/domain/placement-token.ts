import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { customAlphabet } from 'nanoid';

/** Crockford base32: no I, L, O, U, so a token read aloud or typed is not misread. */
export const TOKEN_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const BODY_LEN = 26; // 26 x 5 bits = 130 bits from the CSPRNG (>= the 128 bits of M15 US-M15-06)
const CHECK_LEN = 2;
const randomBody = customAlphabet(TOKEN_ALPHABET, BODY_LEN);

/** Typed form of a token: ATOL-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX (28 characters: 26 random + 2 check). */
export const TOKEN_SHAPE = /^ATOL-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){6}$/;

const mac = (data: string, key: string) => createHmac('sha256', key).update(data).digest();

function checkChars(body: string, key: string): string {
  const d = mac(`chk:${body}`, key);
  let out = '';
  for (let i = 0; i < CHECK_LEN; i++) out += TOKEN_ALPHABET[d[i]! % 32];
  return out;
}

const group = (raw: string) => `ATOL-${raw.match(/.{1,4}/g)!.join('-')}`;

/** A new token from the CSPRNG. The two check characters are an HMAC of the body so a typo is refused without a lookup. */
export function generateToken(key: string): string {
  const body = randomBody();
  return group(body + checkChars(body, key));
}

/**
 * Canonical form of what a person typed or pasted: upper case, separators and the ATOL prefix removed, Crockford
 * look-alikes mapped (O to 0, I and L to 1). Returns null when it cannot be a token.
 */
export function canonicalToken(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s-]/g, '');
  if (s.startsWith('ATOL')) s = s.slice(4);
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== BODY_LEN + CHECK_LEN) return null;
  return [...s].every((c) => TOKEN_ALPHABET.includes(c)) ? s : null;
}

/** True when the check characters match (offline typo detection; says nothing about whether the token was issued). */
export function checkTokenShape(input: string, key: string): boolean {
  const c = canonicalToken(input);
  if (!c) return false;
  const want = Buffer.from(checkChars(c.slice(0, BODY_LEN), key));
  const got = Buffer.from(c.slice(BODY_LEN));
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Keyed hash stored in `placement_tokens.token_hash`: a database copy alone cannot be used to forge or look up tokens. */
export function hashToken(input: string, key: string): string | null {
  const c = canonicalToken(input);
  return c ? mac(`tok:${c}`, key).toString('hex') : null;
}

/** Display form of a canonical token. */
export const formatToken = (canonical: string): string => group(canonical);

/** What is safe to keep or log: the last four characters. */
export const tokenHint = (input: string): string => input.replace(/[^0-9A-Za-z]/g, '').slice(-4);

/** Masked copy kept in the `token` column, e.g. ATOL-••••-••••-…-X4PZ. */
export const maskedToken = (display: string): string => `ATOL-****-${tokenHint(display)}`;

/** Unkeyed sha256 of the canonical token, for CSV exchange (the legacy side can compute it from what its staff type). */
export function sha256Token(input: string): string | null {
  const c = canonicalToken(input);
  return c ? createHash('sha256').update(c).digest('hex') : null;
}
