import {
  createSmsSender,
  dispatchOtp,
  Msg91SmsSender,
  ReloadingSmsSender,
  otpBypassAllowed,
  SmsSender,
  SmsSenderEnv,
  StubSmsSender,
} from './sms-sender';

const tick = () => new Promise((r) => setImmediate(r));

describe('dispatchOtp (D-102)', () => {
  it('does not make the caller wait for a slow provider', async () => {
    let release: () => void = () => undefined;
    const sent: string[] = [];
    const slow: SmsSender = {
      sendOtp: (mobile) =>
        new Promise<void>((resolve) => {
          release = () => {
            sent.push(mobile);
            resolve();
          };
        }),
    };
    dispatchOtp(slow, '9876543210', '123456', 'PASSWORD_RESET'); // returns at once
    await tick();
    expect(sent).toEqual([]);
    release();
    await tick();
    expect(sent).toEqual(['9876543210']);
  });

  it('a failing provider never rejects into the request', async () => {
    const failing: SmsSender = { sendOtp: () => Promise.reject(new Error('provider down')) };
    const thrower: SmsSender = {
      sendOtp: () => {
        throw new Error('sync failure');
      },
    };
    expect(() => dispatchOtp(failing, '9876543210', '123456')).not.toThrow();
    expect(() => dispatchOtp(thrower, '9876543210', '123456')).not.toThrow();
    await tick();
    await tick();
  });
});

describe('OTP channel selection', () => {
  const env = (o: Partial<SmsSenderEnv>): SmsSenderEnv => ({
    NODE_ENV: 'development',
    SMS_ENABLED: false,
    MSG91_BASE_URL: 'https://msg91.test',
    MSG91_HTTP_TIMEOUT_MS: 1000,
    ...o,
  });
  const full = {
    SMS_ENABLED: true,
    MSG91_AUTH_KEY: 'k',
    MSG91_SENDER_ID: 'ATOLTR',
    MSG91_TEMPLATE_OTP_ID: 'tpl',
  };

  it('bypass only in development and test', () => {
    expect(otpBypassAllowed('development')).toBe(true);
    expect(otpBypassAllowed('test')).toBe(true);
    expect(otpBypassAllowed('staging')).toBe(false);
    expect(otpBypassAllowed('production')).toBe(false);
  });

  it('uses MSG91 when configured and sends the code in VAR1 to the 91 number', async () => {
    const calls: { url: string; body: string }[] = [];
    const http = (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return Promise.resolve(new Response(JSON.stringify({ type: 'success', message: 'r1' })));
    };
    const sender = createSmsSender(
      env({ ...full, NODE_ENV: 'production' }),
      { warn: jest.fn(), error: jest.fn() },
      http,
    );
    expect(sender).toBeInstanceOf(Msg91SmsSender);
    await sender.sendOtp('9876543210', '123456');
    const body = JSON.parse(calls[0]!.body);
    expect(body.template_id).toBe('tpl');
    expect(body.recipients[0]).toEqual({ mobiles: '919876543210', VAR1: '123456' });
  });

  it('falls back to the stub in development and test', () => {
    expect(createSmsSender(env({}))).toBeInstanceOf(StubSmsSender);
    expect(createSmsSender(env({ NODE_ENV: 'test' }))).toBeInstanceOf(StubSmsSender);
  });

  it('boots without SMS: a warning in staging, an error in production (staff passwords still work)', () => {
    const log = { warn: jest.fn(), error: jest.fn() };
    expect(createSmsSender(env({ NODE_ENV: 'staging' }), log)).toBeInstanceOf(StubSmsSender);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(createSmsSender(env({ NODE_ENV: 'production' }), log)).toBeInstanceOf(StubSmsSender);
    expect(log.error).toHaveBeenCalledWith(expect.stringMatching(/OTP SMS is not configured/));
    expect(
      createSmsSender(
        env({ ...full, MSG91_TEMPLATE_OTP_ID: undefined, NODE_ENV: 'production' }),
        log,
      ),
    ).toBeInstanceOf(StubSmsSender);
    expect(log.error).toHaveBeenCalledTimes(2);
  });
});

describe('ReloadingSmsSender (D-114)', () => {
  it('rebuilds the sender only when the overlay version changes', async () => {
    let version = 1;
    const sends: string[] = [];
    const build = jest.fn(() => {
      const tag = `v${version}`;
      return {
        sendOtp: async (m: string) => void sends.push(`${tag}:${m}`),
      } as unknown as SmsSender;
    });
    const s = new ReloadingSmsSender(build, () => version);
    await s.sendOtp('9845012345', '1');
    await s.sendOtp('9845012345', '2');
    expect(build).toHaveBeenCalledTimes(1);
    version = 2;
    await s.sendOtp('9845012345', '3');
    expect(build).toHaveBeenCalledTimes(2);
    expect(sends).toEqual(['v1:9845012345', 'v1:9845012345', 'v2:9845012345']);
  });
});
