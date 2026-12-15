import type { Env } from '../../config/env.schema';
import { buildIntegrations, EDITABLE_KEYS, maskSecret } from './integrations.service';

const cfg = (o: Partial<Record<keyof Env, unknown>>) => (k: keyof Env) => o[k];

describe('integrations status', () => {
  it('masks secrets to the last 4 characters and never returns a full secret', () => {
    const token = 'EAAGsuperSecretToken1234';
    const out = buildIntegrations(
      cfg({
        WHATSAPP_ENABLED: true,
        WHATSAPP_ACCESS_TOKEN: token,
        WHATSAPP_APP_SECRET: 'short',
        WHATSAPP_WABA_ID: '123',
        WHATSAPP_PHONE_NUMBER_ID: '456',
        WHATSAPP_VERIFY_TOKEN: 'verify-token-value',
        WHATSAPP_GRAPH_VERSION: 'v20.0',
      }),
    );
    const wa = out.find((i) => i.key === 'whatsapp')!;
    expect(wa.enabled).toBe(true);
    expect(wa.configured).toBe(true);
    expect(wa.fields.find((f) => f.name === 'WHATSAPP_ACCESS_TOKEN')!.hint).toBe('••••1234');
    expect(wa.fields.find((f) => f.name === 'WHATSAPP_APP_SECRET')!.hint).toBe('••••');
    expect(wa.fields.find((f) => f.name === 'WHATSAPP_GRAPH_VERSION')!.hint).toBe('v20.0');
    const json = JSON.stringify(out);
    expect(json).not.toContain(token);
    expect(json).not.toContain('verify-token-value');
  });

  it('reports not configured and off when nothing is set', () => {
    const out = buildIntegrations(cfg({}));
    const sms = out.find((i) => i.key === 'sms')!;
    expect(sms.enabled).toBe(false);
    expect(sms.configured).toBe(false);
    expect(sms.fields.every((f) => !f.set || !f.secret)).toBe(true);
    expect(out.find((i) => i.key === 'storage')!.enabled).toBe(true);
  });

  it('firebase needs the key file to exist; AI needs at least one key', () => {
    const base = { PUSH_ENABLED: true, FIREBASE_SERVICE_ACCOUNT_PATH: '/x/fcm.json' };
    expect(
      buildIntegrations(cfg(base), () => false).find((i) => i.key === 'push')!.configured,
    ).toBe(false);
    expect(buildIntegrations(cfg(base), () => true).find((i) => i.key === 'push')!.configured).toBe(
      true,
    );
    expect(
      buildIntegrations(cfg({ AI_ENABLED: true })).find((i) => i.key === 'ai')!.configured,
    ).toBe(false);
    expect(
      buildIntegrations(cfg({ AI_ENABLED: true, GEMINI_API_KEY: 'AIza-key-abcdefgh9999' })).find(
        (i) => i.key === 'ai',
      )!.configured,
    ).toBe(true);
  });

  it('maskSecret hides short values completely', () => {
    expect(maskSecret('abcd')).toBe('••••');
    expect(maskSecret('abcdefghijkl')).toBe('••••ijkl');
  });

  it('marks where a value comes from and lets pasted Firebase JSON configure push (D-114)', () => {
    const out = buildIntegrations(
      cfg({ PUSH_ENABLED: true, FIREBASE_SERVICE_ACCOUNT_JSON: '{"client_email":"x"}' }),
      () => false,
      (k) => k === 'FIREBASE_SERVICE_ACCOUNT_JSON',
    );
    const push = out.find((i) => i.key === 'push')!;
    expect(push.configured).toBe(true);
    const field = push.fields.find((f) => f.name === 'FIREBASE_SERVICE_ACCOUNT_JSON')!;
    expect(field).toMatchObject({
      source: 'admin',
      secret: true,
      type: 'multiline',
      editable: true,
    });
    expect(push.fields.find((f) => f.name === 'FIREBASE_SERVICE_ACCOUNT_PATH')!.editable).toBe(
      false,
    );
  });

  it('never allows server paths or core keys to be saved from the screen', () => {
    for (const k of [
      'DATABASE_URL',
      'JWT_SECRET',
      'SECRETS_ENC_KEY',
      'REDIS_URL',
      'TOKEN_HMAC_KEY',
      'STORAGE_LOCAL_ROOT',
      'FIREBASE_SERVICE_ACCOUNT_PATH',
      'LEGACY_EXCHANGE_DIR',
      'WHATSAPP_FLOW_PRIVATE_KEY_PATH',
    ])
      expect(EDITABLE_KEYS.has(k)).toBe(false);
    expect(EDITABLE_KEYS.has('WHATSAPP_ACCESS_TOKEN')).toBe(true);
  });
});
