import { connectWithRetry } from './connect-with-retry';

const opts = (log = jest.fn()) => ({ maxAttempts: 4, maxDelayMs: 5, startDelayMs: 1, log });

describe('connectWithRetry', () => {
  it('retries a dropped connection (P1001) until it comes back and logs each try', async () => {
    const connect = jest
      .fn()
      .mockRejectedValueOnce(new Error("P1001: Can't reach database server at db:5432"))
      .mockRejectedValueOnce(new Error('P1001: again'))
      .mockResolvedValue(undefined);
    const log = jest.fn();
    await connectWithRetry(connect, opts(log));
    expect(connect).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0][0]).toContain('attempt 1/4');
  });

  it('gives up after the bounded number of attempts with the last error', async () => {
    const connect = jest.fn().mockRejectedValue(new Error('P1001: down'));
    await expect(connectWithRetry(connect, opts())).rejects.toThrow('P1001: down');
    expect(connect).toHaveBeenCalledTimes(4);
  });

  it('connects first time without logging', async () => {
    const log = jest.fn();
    await connectWithRetry(jest.fn().mockResolvedValue(1), opts(log));
    expect(log).not.toHaveBeenCalled();
  });
});
