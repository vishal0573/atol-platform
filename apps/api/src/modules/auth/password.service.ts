import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/** argon2id, memory 64 MB, t=3, p=1 (doc 06 section 2). */
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} satisfies argon2.HashOptions;

@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, OPTIONS);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, OPTIONS);
  }

  /** Burns the same CPU as a real verification so unknown identifiers are not distinguishable by timing. */
  async verifyDummy(plain: string): Promise<void> {
    this.dummyHash ??= this.hash('atol-dummy-password');
    await this.verify(await this.dummyHash, plain);
  }
}
