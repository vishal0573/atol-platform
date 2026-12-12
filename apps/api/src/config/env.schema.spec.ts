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
  TRUST_PROXY: '1',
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

  it('requires the secrets key and refuses the .env.example placeholders in production', () => {
    expect(() => validateEnv({ ...prod, SECRETS_ENC_KEY: undefined })).toThrow(/SECRETS_ENC_KEY/);
    // the committed examples are base64 of "dev-only-...-change-me"
    const devKey = Buffer.from('dev-only-32-byte-key-change-me').toString('base64');
    const devHmac = Buffer.from('dev-only-hmac-key-change-me-32b').toString('base64');
    expect(() => validateEnv({ ...prod, SECRETS_ENC_KEY: devKey })).toThrow(/placeholder/);
    expect(() => validateEnv({ ...prod, TOKEN_HMAC_KEY: devHmac })).toThrow(/placeholder/);
    expect(() => validateEnv({ ...base, TOKEN_HMAC_KEY: devHmac })).not.toThrow();
  });

  it('needs the previous key id when a previous secrets key is set', () => {
    expect(() => validateEnv({ ...prod, SECRETS_ENC_KEY_PREVIOUS: 'p'.repeat(44) })).toThrow(
      /SECRETS_ENC_KEY_PREVIOUS_ID/,
    );
    expect(() =>
      validateEnv({
        ...prod,
        SECRETS_ENC_KEY_PREVIOUS: 'p'.repeat(44),
        SECRETS_ENC_KEY_PREVIOUS_ID: 'k0',
      }),
    ).not.toThrow();
  });

  it('refuses a wildcard CORS origin in production only', () => {
    expect(() => validateEnv({ ...prod, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() => validateEnv({ ...base, CORS_ORIGINS: '*' })).not.toThrow();
  });

  it('refuses the placeholder or a short METRICS_TOKEN in production only', () => {
    expect(() => validateEnv({ ...prod, METRICS_TOKEN: 'dev-only' })).toThrow(/METRICS_TOKEN/);
    expect(() => validateEnv({ ...prod, METRICS_TOKEN: 'short-token' })).toThrow(/METRICS_TOKEN/);
    expect(() => validateEnv({ ...prod, METRICS_TOKEN: 'm'.repeat(64) })).not.toThrow();
    expect(() =>
      validateEnv({ ...prod, METRICS_ENABLED: 'false', METRICS_TOKEN: 'dev-only' }),
    ).not.toThrow();
    expect(() => validateEnv({ ...base, METRICS_TOKEN: 'dev-only' })).not.toThrow();
  });

  it('keeps development lenient', () => {
    expect(() =>
      validateEnv({ ...base, SECRETS_ENC_KEY: 'dev', OTP_DEV_BYPASS: '000000' }),
    ).not.toThrow();
  });
});

describe('env schema: LICENSED_PHASES (D-96)', () => {
  it('defaults to phase 1 and accepts a comma list', () => {
    expect(validateEnv({ ...base }).LICENSED_PHASES).toBe('1');
    expect(validateEnv({ ...base, LICENSED_PHASES: '' }).LICENSED_PHASES).toBe('1');
    expect(validateEnv({ ...base, LICENSED_PHASES: '1, 2,3' }).LICENSED_PHASES).toBe('1, 2,3');
  });

  it('refuses anything that is not a list of 1, 2, 3', () => {
    for (const bad of ['4', '0', 'all', '1,,2', '1;2'])
      expect(() => validateEnv({ ...base, LICENSED_PHASES: bad })).toThrow(/LICENSED_PHASES/);
  });
});

describe('env schema: staging and proxy guards', () => {
  it('refuses the OTP bypass in staging but allows it in development and test', () => {
    const stg = { ...base, NODE_ENV: 'staging', TRUST_PROXY: '1' };
    expect(() => validateEnv({ ...stg, OTP_DEV_BYPASS: '000000' })).toThrow(/OTP_DEV_BYPASS/);
    expect(() => validateEnv(stg)).not.toThrow();
    for (const NODE_ENV of ['development', 'test']) {
      expect(() => validateEnv({ ...base, NODE_ENV, OTP_DEV_BYPASS: '000000' })).not.toThrow();
    }
  });

  it('requires TRUST_PROXY >= 1 in production and staging', () => {
    expect(() => validateEnv({ ...prod, TRUST_PROXY: '0' })).toThrow(/TRUST_PROXY/);
    expect(() => validateEnv({ ...base, NODE_ENV: 'staging' })).toThrow(/TRUST_PROXY/);
    expect(() => validateEnv({ ...base, NODE_ENV: 'development' })).not.toThrow();
  });
});
