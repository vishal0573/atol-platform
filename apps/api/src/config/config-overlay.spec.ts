import { ConfigService } from '@nestjs/config';
import {
  clearOverlayForTests,
  envOnly,
  installConfigOverlay,
  overlayHas,
  overlayVersion,
  parseEnvValue,
  setOverlay,
} from './config-overlay';

describe('config overlay (D-114)', () => {
  beforeAll(() => installConfigOverlay());
  afterEach(() => clearOverlayForTests());

  const config = () =>
    new ConfigService({ WHATSAPP_ENABLED: false, MSG91_AUTH_KEY: 'from-env' }) as ConfigService<
      Record<string, unknown>,
      true
    >;

  it('a saved value wins over the env value; removing it falls back to env', () => {
    const c = config();
    expect(c.get('MSG91_AUTH_KEY')).toBe('from-env');
    setOverlay({ MSG91_AUTH_KEY: 'from-admin', WHATSAPP_ENABLED: 'true' });
    expect(c.get('MSG91_AUTH_KEY')).toBe('from-admin');
    expect(c.get('WHATSAPP_ENABLED')).toBe(true); // parsed with the env schema
    expect(overlayHas('MSG91_AUTH_KEY')).toBe(true);
    expect(envOnly(c as never, 'MSG91_AUTH_KEY' as never)).toBe('from-env');
    setOverlay({});
    expect(c.get('MSG91_AUTH_KEY')).toBe('from-env');
  });

  it('bumps the version only when values change', () => {
    setOverlay({ MSG91_AUTH_KEY: 'a' });
    const v = overlayVersion();
    setOverlay({ MSG91_AUTH_KEY: 'a' });
    expect(overlayVersion()).toBe(v);
    setOverlay({ MSG91_AUTH_KEY: 'b' });
    expect(overlayVersion()).toBe(v + 1);
  });

  it('ignores values that do not parse and keys not in the schema', () => {
    setOverlay({ WHATSAPP_API_BASE_URL: 'not a url', NOT_A_KEY: 'x' });
    expect(overlayHas('WHATSAPP_API_BASE_URL')).toBe(false);
    expect(overlayHas('NOT_A_KEY')).toBe(false);
    expect(() => parseEnvValue('LEGACY_MODE', 'sideways')).toThrow();
    expect(parseEnvValue('MSG91_HTTP_TIMEOUT_MS', '5000')).toBe(5000);
  });
});
