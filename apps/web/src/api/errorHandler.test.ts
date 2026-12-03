import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '@/i18n';
import { errorMessage } from './errorHandler';
import { AppError } from './problem';

afterEach(async () => {
  await setLanguage('en');
});

describe('errorMessage with problem params', () => {
  it('LEVEL_IN_USE shows the count, singular and plural', () => {
    const one = new AppError({ status: 409, code: 'LEVEL_IN_USE', params: { count: 1, rank: 5 } });
    const many = new AppError({ status: 409, code: 'LEVEL_IN_USE', params: { count: 7, rank: 5 } });
    expect(errorMessage(one)).toContain('1 person still holds');
    expect(errorMessage(many)).toContain('7 people still hold');
  });

  it('ROLE_IN_USE reads the `users` param', () => {
    const e = new AppError({ status: 409, code: 'ROLE_IN_USE', params: { users: 3 } });
    expect(errorMessage(e)).toContain('3 people still hold this role');
  });

  it('is localised in Hindi and falls back to the plain text without params', async () => {
    await setLanguage('hi');
    const e = new AppError({ status: 409, code: 'ROLE_IN_USE', params: { users: 3 } });
    expect(errorMessage(e)).toContain('3');
    expect(errorMessage(e)).toContain('रोल');
    const bare = new AppError({ status: 409, code: 'ROLE_IN_USE' });
    expect(errorMessage(bare)).not.toContain('{{');
  });
});
