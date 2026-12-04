import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVITY_KEY, DEFAULT_IDLE_MINUTES, useIdleLogout } from './idle';
import { IdleGuard } from './IdleGuard';

const MIN = 60_000;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  delete (window as { atolDesktop?: unknown }).atolDesktop;
});

describe('useIdleLogout', () => {
  it('defaults to 30 minutes', () => expect(DEFAULT_IDLE_MINUTES).toBe(30));

  it('warns 60 s before the limit and signs out at the limit', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() => useIdleLogout({ minutes: 30, onExpire }));
    act(() => void vi.advanceTimersByTime(29 * MIN - 5000));
    expect(result.current.secondsLeft).toBeNull();
    act(() => void vi.advanceTimersByTime(10_000));
    expect(result.current.secondsLeft).toBeGreaterThan(0);
    expect(result.current.secondsLeft).toBeLessThanOrEqual(60);
    expect(onExpire).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(MIN));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('activity resets the timer before the warning', () => {
    const onExpire = vi.fn();
    renderHook(() => useIdleLogout({ minutes: 30, onExpire }));
    act(() => void vi.advanceTimersByTime(25 * MIN));
    act(() => void window.dispatchEvent(new Event('keydown')));
    act(() => void vi.advanceTimersByTime(25 * MIN));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('during the warning only "stay" resets; mouse moves do not', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() => useIdleLogout({ minutes: 30, onExpire }));
    act(() => void vi.advanceTimersByTime(29 * MIN + 10_000));
    act(() => void window.dispatchEvent(new Event('pointermove')));
    expect(result.current.secondsLeft).not.toBeNull();
    act(() => result.current.stay());
    expect(result.current.secondsLeft).toBeNull();
    act(() => void vi.advanceTimersByTime(29 * MIN));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('activity in another tab (shared storage) keeps this tab signed in', () => {
    const onExpire = vi.fn();
    renderHook(() => useIdleLogout({ minutes: 30, onExpire }));
    act(() => void vi.advanceTimersByTime(29 * MIN));
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    act(() => void vi.advanceTimersByTime(29 * MIN));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(2 * MIN));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('desktop OS idle time at the limit signs out at once', () => {
    let push: (s: number) => void = () => undefined;
    (window as unknown as { atolDesktop: unknown }).atolDesktop = {
      onIdle: (cb: (s: number) => void) => {
        push = cb;
        return () => undefined;
      },
    };
    const onExpire = vi.fn();
    renderHook(() => useIdleLogout({ minutes: 30, onExpire }));
    push(100);
    expect(onExpire).not.toHaveBeenCalled();
    push(30 * 60);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
});

describe('IdleGuard', () => {
  it('shows the countdown dialog and "Stay signed in" dismisses it', async () => {
    const onExpire = vi.fn();
    render(<IdleGuard onExpire={onExpire} minutes={2} />);
    act(() => void vi.advanceTimersByTime(MIN + 5000));
    expect(screen.getByText(/signed out in \d+ seconds?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /stay signed in/i }));
    act(() => void vi.advanceTimersByTime(1000));
    act(() => void vi.advanceTimersByTime(100 * 1000));
    expect(onExpire).not.toHaveBeenCalled();
  });
});
