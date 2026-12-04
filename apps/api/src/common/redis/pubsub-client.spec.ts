import { pubSubRetryStrategy, rateLimitedErrorLog } from './pubsub-client';

describe('pub/sub client helpers', () => {
  it('logs the first error, then at most one per interval with a count of the swallowed ones', () => {
    let t = 1000;
    const warn = jest.fn();
    const log = rateLimitedErrorLog(warn, 'pub Redis error', 30_000, () => t);
    log(new Error('ECONNRESET'));
    log(new Error('ECONNRESET'));
    log(new Error('ECONNRESET'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('pub Redis error: ECONNRESET');
    t += 31_000;
    log(new Error('ECONNREFUSED'));
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1][0]).toContain('ECONNREFUSED (2 similar error(s)');
  });

  it('reconnects forever with a capped delay', () => {
    expect(pubSubRetryStrategy(1)).toBe(200);
    expect(pubSubRetryStrategy(100)).toBe(5000);
  });
});
