import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  privateDecrypt,
  constants,
} from 'node:crypto';

/** Body Meta posts to a Flow data-exchange endpoint (WhatsApp Flows endpoint spec). */
export interface EncryptedFlowRequest {
  encrypted_flow_data: string;
  encrypted_aes_key: string;
  initial_vector: string;
}

export class FlowCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FlowCryptoError';
  }
}

export interface DecryptedFlowRequest<T = unknown> {
  payload: T;
  aesKey: Buffer;
  iv: Buffer;
}

const TAG_LENGTH = 16;
const algorithmFor = (key: Buffer): 'aes-128-gcm' | 'aes-256-gcm' => {
  if (key.length === 16) return 'aes-128-gcm';
  if (key.length === 32) return 'aes-256-gcm';
  throw new FlowCryptoError('Unsupported AES key length');
};

export function isEncryptedFlowRequest(body: unknown): body is EncryptedFlowRequest {
  const b = body as Partial<EncryptedFlowRequest> | null;
  return (
    !!b &&
    typeof b.encrypted_flow_data === 'string' &&
    typeof b.encrypted_aes_key === 'string' &&
    typeof b.initial_vector === 'string'
  );
}

/**
 * Unwraps the AES key with RSA-OAEP (SHA-256) and decrypts the AES-GCM payload (the 16-byte auth tag is the last
 * 16 bytes of `encrypted_flow_data`). Any failure is a FlowCryptoError: the endpoint answers HTTP 421 so Meta
 * re-fetches the public key.
 */
export function decryptFlowRequest<T = unknown>(
  body: EncryptedFlowRequest,
  privateKeyPem: string,
  passphrase?: string,
): DecryptedFlowRequest<T> {
  try {
    const key = createPrivateKey({ key: privateKeyPem, format: 'pem', passphrase });
    const aesKey = privateDecrypt(
      { key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(body.encrypted_aes_key, 'base64'),
    );
    const data = Buffer.from(body.encrypted_flow_data, 'base64');
    if (data.length <= TAG_LENGTH) throw new FlowCryptoError('Payload too short');
    const iv = Buffer.from(body.initial_vector, 'base64');
    const decipher = createDecipheriv(algorithmFor(aesKey), aesKey, iv);
    decipher.setAuthTag(data.subarray(data.length - TAG_LENGTH));
    const clear = Buffer.concat([
      decipher.update(data.subarray(0, data.length - TAG_LENGTH)),
      decipher.final(),
    ]);
    return { payload: JSON.parse(clear.toString('utf8')) as T, aesKey, iv };
  } catch (e) {
    if (e instanceof FlowCryptoError) throw e;
    throw new FlowCryptoError('Cannot decrypt the Flow request');
  }
}

/** Encrypts the response with the same AES key and the request IV with every byte flipped; returns base64(ciphertext + tag). */
export function encryptFlowResponse(response: unknown, aesKey: Buffer, requestIv: Buffer): string {
  const flipped = Buffer.from(requestIv.map((b) => ~b & 0xff));
  const cipher = createCipheriv(algorithmFor(aesKey), aesKey, flipped);
  return Buffer.concat([
    cipher.update(JSON.stringify(response), 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('base64');
}
