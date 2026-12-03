import { PasswordService } from './password.service';

describe('PasswordService (argon2id)', () => {
  const svc = new PasswordService();

  it('hashes with argon2id and verifies', async () => {
    const hash = await svc.hash('Admin@12345');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await svc.verify(hash, 'Admin@12345')).toBe(true);
    expect(await svc.verify(hash, 'wrong')).toBe(false);
    expect(svc.needsRehash(hash)).toBe(false);
  });

  it('never throws on malformed hashes', async () => {
    expect(await svc.verify('not-a-hash', 'x')).toBe(false);
  });
});
