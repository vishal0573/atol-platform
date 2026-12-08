import { dispatchOtp, SmsSender } from './sms-sender';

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
