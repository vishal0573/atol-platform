import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ powerMonitor: { getSystemIdleTime: () => 0 } }));
vi.mock('./window', () => ({ getMainWindow: () => null }));

import { IDLE_REPORT_MS, startIdleReporter } from './idle';

afterEach(() => vi.useRealTimers());

describe('startIdleReporter', () => {
  it('sends the OS idle seconds every 15 s and stops when asked', () => {
    vi.useFakeTimers();
    const send = vi.fn();
    let idle = 40;
    const stop = startIdleReporter({ idleSeconds: () => idle, send });
    vi.advanceTimersByTime(IDLE_REPORT_MS);
    expect(send).toHaveBeenCalledWith(40);
    idle = 55;
    vi.advanceTimersByTime(IDLE_REPORT_MS);
    expect(send).toHaveBeenLastCalledWith(55);
    stop();
    vi.advanceTimersByTime(IDLE_REPORT_MS * 3);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
