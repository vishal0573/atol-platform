import { createHmac, timingSafeEqual } from 'node:crypto';

/** `sha256=<hex>` over the raw request body with the Meta app secret (X-Hub-Signature-256). */
export function computeSignature(rawBody: Buffer | string, appSecret: string): string {
  return `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
}

/**
 * Constant-time check of `X-Hub-Signature-256`. False when the secret or header is missing, malformed, or wrong.
 * Compared as equal-length buffers so `timingSafeEqual` never throws and length does not leak through timing.
 */
export function verifySignature(
  rawBody: Buffer | string | undefined,
  header: string | undefined,
  appSecret: string | undefined,
): boolean {
  if (!rawBody || !header || !appSecret) return false;
  const expected = Buffer.from(computeSignature(rawBody, appSecret), 'utf8');
  const given = Buffer.from(header.trim(), 'utf8');
  if (given.length !== expected.length) {
    // still burn a comparison so timing does not reveal the length mismatch path
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(expected, given);
}
