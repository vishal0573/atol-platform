import { validateEnv } from './env.schema';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379/0',
  JWT_SECRET: 'x'.repeat(32),
  TOKEN_HMAC_KEY: 'h'.repeat(40),
};
const prod = {
  ...base,
  NODE_ENV: 'production',
  JWT_PRIVATE_KEY_PATH: '/keys/private.pem',
  JWT_PUBLIC_KEY_PATH: '/keys/public.pem',
  SECRETS_ENC_KEY: 's'.repeat(44),
};

describe('env schema: production guards', () => {
  it('accepts a complete production configuration', () => {
    expect(() => validateEnv(prod)).not.toThrow();
  });

  it('refuses the OTP dev bypass and HS256-only keys in production', () => {
    expect(() => validateEnv({ ...prod, OTP_DEV_BYPASS: '000000' })).toThrow(/OTP_DEV_BYPASS/);
    expect(() =>
      validateEnv({ ...prod, JWT_PRIVATE_KEY_PATH: undefined, JWT_PUBLIC_KEY_PATH: undefined }),
    ).toThrow(/RS256/);
  });

  it('refuses short key material in production', () => {
    expect(() => validateEnv({ ...prod, TOKEN_HMAC_KEY: 'short-but-16-chars' })).toThrow(
      /TOKEN_HMAC_KEY/,
    );
    expect(() => validateEnv({ ...prod, SECRETS_ENC_KEY: 'dev-only' })).toThrow(/SECRETS_ENC_KEY/);
  });

  it('refuses a wildcard CORS origin in production only', () => {
    expect(() => validateEnv({ ...prod, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() => validateEnv({ ...base, CORS_ORIGINS: '*' })).not.toThrow();
  });

  it('keeps development lenient', () => {
    expect(() =>
      validateEnv({ ...base, SECRETS_ENC_KEY: 'dev', OTP_DEV_BYPASS: '000000' }),
    ).not.toThrow();
  });
});
