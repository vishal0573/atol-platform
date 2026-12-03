import {
  constants,
  createCipheriv,
  createDecipheriv,
  publicEncrypt,
  randomBytes,
} from 'node:crypto';
import { createServer, IncomingMessage, Server } from 'node:http';
import { computeSignature } from '../src/modules/whatsapp/domain/signature';
import { FLOW_PUBLIC_KEY, WA } from './wa-env';

export interface FakeCall {
  method: string;
  path: string;
  body: any;
}

/** A local stand-in for graph.facebook.com: records requests, answers like the Cloud API. */
export class FakeGraph {
  readonly calls: FakeCall[] = [];
  private server?: Server;
  private n = 0;
  failNext?: { status: number; body: unknown };

  start(): Promise<void> {
    this.server = createServer((req: IncomingMessage, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        const body = raw ? JSON.parse(raw) : undefined;
        const path = (req.url ?? '').split('?')[0] as string;
        this.calls.push({ method: req.method ?? '', path, body });
        const send = (status: number, payload: unknown) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(payload));
        };
        if (this.failNext) {
          const f = this.failNext;
          this.failNext = undefined;
          return send(f.status, f.body);
        }
        if (path.endsWith('/messages'))
          return send(200, { messages: [{ id: `wamid.FAKE${++this.n}_${Date.now()}` }] });
        if (path.endsWith('/message_templates'))
          return send(200, { id: `tpl_${Date.now()}`, status: 'PENDING', category: 'UTILITY' });
        if (path.endsWith(`/${WA.phoneNumberId}`))
          return send(200, {
            display_phone_number: '+91 99999 00000',
            quality_rating: 'GREEN',
            messaging_limit_tier: 'TIER_1K',
          });
        send(404, { error: { message: 'not found', code: 100 } });
      });
    });
    return new Promise((resolve) => this.server?.listen(WA.fakePort, '127.0.0.1', resolve));
  }

  stop(): Promise<void> {
    return new Promise((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
  }

  sent(): FakeCall[] {
    return this.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/messages'));
  }
}

/** Signs and returns a webhook body exactly as Meta would. */
export function signed(body: unknown, secret = WA.appSecret) {
  const raw = JSON.stringify(body);
  return { raw, signature: computeSignature(raw, secret) };
}

export const waPayload = (value: Record<string, unknown>, field = 'messages') => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: WA.waba,
      time: Math.floor(Date.now() / 1000),
      changes: [
        {
          field,
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '9199990000', phone_number_id: WA.phoneNumberId },
            ...value,
          },
        },
      ],
    },
  ],
});

/** Meta-side encryption of a Flow request (RSA-OAEP key wrap + AES-128-GCM). */
export function encryptFlowRequest(payload: unknown) {
  const aesKey = randomBytes(16);
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-128-gcm', aesKey, iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return {
    aesKey,
    iv,
    body: {
      encrypted_flow_data: data.toString('base64'),
      encrypted_aes_key: publicEncrypt(
        { key: FLOW_PUBLIC_KEY, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
        aesKey,
      ).toString('base64'),
      initial_vector: iv.toString('base64'),
    },
  };
}

export function decryptFlowResponse(base64: string, aesKey: Buffer, iv: Buffer): any {
  const raw = Buffer.from(base64, 'base64');
  const flipped = Buffer.from(iv.map((b) => ~b & 0xff));
  const d = createDecipheriv('aes-128-gcm', aesKey, flipped);
  d.setAuthTag(raw.subarray(raw.length - 16));
  return JSON.parse(
    Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString('utf8'),
  );
}

export const waitUntil = async <T>(
  fn: () => Promise<T | undefined | false>,
  ms = 8000,
  step = 100,
): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('waitUntil timed out');
    await new Promise((r) => setTimeout(r, step));
  }
};
