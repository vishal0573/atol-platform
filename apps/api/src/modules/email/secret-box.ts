import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';

/**
 * AES-256-GCM envelope for mailbox tokens and passwords at rest (doc 06). Key: SECRETS_ENC_KEY (any string, hashed to 32 bytes) with
 * a key id prefix so keys can rotate. Uses node:crypto's AEAD directly; no custom primitives.
 */
@Injectable()
export class SecretBox {
  constructor(private readonly config: ConfigService<Env, true>) {}

  private key(kid?: string): Buffer {
    const currentId = this.config.get('SECRETS_ENC_KEY_ID', { infer: true });
    let raw: string | undefined;
    if (kid === undefined || kid === currentId) {
      raw = this.config.get('SECRETS_ENC_KEY', { infer: true });
    } else if (kid === this.config.get('SECRETS_ENC_KEY_PREVIOUS_ID', { infer: true })) {
      // rotation: secrets written before the key changed still open with the previous key
      raw = this.config.get('SECRETS_ENC_KEY_PREVIOUS', { infer: true });
    } else {
      throw new Error(`secret encrypted with unknown key id "${kid}"`);
    }
    if (!raw) throw new AppException('PROVIDER_UNAVAILABLE');
    // any key material becomes a 32-byte AES key (SHA-256), so a short or oddly encoded dev key still works
    return createHash('sha256').update(raw).digest();
  }
  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key(undefined), iv);
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    const kid = this.config.get('SECRETS_ENC_KEY_ID', { infer: true });
    return [
      kid,
      iv.toString('base64'),
      c.getAuthTag().toString('base64'),
      ct.toString('base64'),
    ].join(':');
  }

  decrypt(box: string): string {
    const [kid, iv, tag, ct] = box.split(':');
    if (!kid || !iv || !tag || !ct) throw new Error('malformed secret');
    const d = createDecipheriv('aes-256-gcm', this.key(kid), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
  }
}
