import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { SecretBox } from './secret-box';

const KEY_A = 'a'.repeat(44);
const KEY_B = 'b'.repeat(44);

function box(env: Record<string, string | undefined>): SecretBox {
  const config = { get: (k: string) => env[k] } as unknown as ConfigService<Env, true>;
  return new SecretBox(config);
}

describe('SecretBox', () => {
  it('round-trips with the current key and tags the key id', () => {
    const b = box({ SECRETS_ENC_KEY: KEY_A, SECRETS_ENC_KEY_ID: 'k1' });
    const sealed = b.encrypt('mailbox-password');
    expect(sealed.startsWith('k1:')).toBe(true);
    expect(b.decrypt(sealed)).toBe('mailbox-password');
  });

  it('opens secrets written with the previous key after a rotation', () => {
    const old = box({ SECRETS_ENC_KEY: KEY_A, SECRETS_ENC_KEY_ID: 'k1' }).encrypt('token-1');
    const rotated = box({
      SECRETS_ENC_KEY: KEY_B,
      SECRETS_ENC_KEY_ID: 'k2',
      SECRETS_ENC_KEY_PREVIOUS: KEY_A,
      SECRETS_ENC_KEY_PREVIOUS_ID: 'k1',
    });
    expect(rotated.decrypt(old)).toBe('token-1');
    expect(rotated.encrypt('token-2').startsWith('k2:')).toBe(true);
  });

  it('refuses a box from an unknown key id instead of trying the wrong key', () => {
    const sealed = box({ SECRETS_ENC_KEY: KEY_A, SECRETS_ENC_KEY_ID: 'k1' }).encrypt('x');
    const other = box({ SECRETS_ENC_KEY: KEY_B, SECRETS_ENC_KEY_ID: 'k3' });
    expect(() => other.decrypt(sealed)).toThrow('unknown key id');
  });
});
