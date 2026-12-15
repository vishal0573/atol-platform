import { ConfigService } from '@nestjs/config';
import { IntegrationTester, safeDetail } from './integration-tester';

const cfg = (o: Record<string, unknown>) => new ConfigService(o) as never;
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('IntegrationTester (D-114)', () => {
  it('safeDetail removes secrets and key= parameters', () => {
    expect(safeDetail('bad token EAAGsecret1 here', ['EAAGsecret1'])).toBe('bad token •••• here');
    expect(safeDetail('GET /x?key=AIzaXYZ&a=1', [])).toBe('GET /x?key=••••&a=1');
  });

  it('WhatsApp: reads the phone number with the token; a refusal never echoes the token', async () => {
    const calls: string[] = [];
    const t = new IntegrationTester(
      cfg({
        WHATSAPP_PHONE_NUMBER_ID: '123',
        WHATSAPP_ACCESS_TOKEN: 'EAAGtoken9999',
        WHATSAPP_API_BASE_URL: 'https://graph.facebook.com',
        WHATSAPP_GRAPH_VERSION: 'v20.0',
      }),
      (url) => {
        calls.push(url);
        return json(200, { display_phone_number: '+91 98450 00000', verified_name: 'ATOL' });
      },
    );
    await expect(t.run('whatsapp')).resolves.toEqual({
      ok: true,
      code: 'connected',
      detail: 'ATOL · +91 98450 00000',
    });
    expect(calls[0]).toBe(
      'https://graph.facebook.com/v20.0/123?fields=display_phone_number,verified_name',
    );

    const bad = new IntegrationTester(
      cfg({
        WHATSAPP_PHONE_NUMBER_ID: '123',
        WHATSAPP_ACCESS_TOKEN: 'EAAGtoken9999',
        WHATSAPP_API_BASE_URL: 'https://graph.facebook.com',
        WHATSAPP_GRAPH_VERSION: 'v20.0',
      }),
      () => json(401, { error: { message: 'Invalid token EAAGtoken9999' } }),
    );
    const r = await bad.run('whatsapp');
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain('EAAGtoken9999');
  });

  it('reports missing settings without calling the network', async () => {
    const http = jest.fn();
    const t = new IntegrationTester(cfg({ AI_HTTP_TIMEOUT_MS: 1000 }), http);
    await expect(t.run('whatsapp')).resolves.toMatchObject({ ok: false, code: 'missing' });
    await expect(t.run('maps')).resolves.toMatchObject({ ok: false, code: 'missing' });
    await expect(t.run('ai')).resolves.toMatchObject({ ok: false, code: 'missing' });
    await expect(t.run('nope')).resolves.toMatchObject({ ok: false, code: 'unknown' });
    expect(http).not.toHaveBeenCalled();
  });

  it('SMS needs a valid Indian mobile and masks it in the result', async () => {
    const http = jest.fn(() => json(200, { type: 'success', message: 'req-1' }));
    const t = new IntegrationTester(
      cfg({
        MSG91_BASE_URL: 'https://control.msg91.com',
        MSG91_AUTH_KEY: 'authkey-123456',
        MSG91_SENDER_ID: 'ATOLTR',
        MSG91_TEMPLATE_OTP_ID: 'tpl',
        MSG91_HTTP_TIMEOUT_MS: 1000,
      }),
      http,
    );
    await expect(t.run('sms', { mobile: '12345' })).resolves.toMatchObject({ code: 'need_mobile' });
    await expect(t.run('sms', { mobile: '9845012345' })).resolves.toEqual({
      ok: true,
      code: 'sent',
      detail: '+91 ••••• 2345',
    });
    expect(http).toHaveBeenCalledTimes(1);
  });

  it('Sentry: checks the DSN shape only', async () => {
    const t = (dsn?: string) => new IntegrationTester(cfg({ SENTRY_DSN: dsn }), jest.fn());
    await expect(t('https://abc@o1.ingest.sentry.io/123').run('sentry')).resolves.toMatchObject({
      ok: true,
      code: 'dsn_valid_restart',
    });
    await expect(t('https://o1.ingest.sentry.io/x').run('sentry')).resolves.toMatchObject({
      ok: false,
      code: 'invalid_dsn',
    });
  });
});
