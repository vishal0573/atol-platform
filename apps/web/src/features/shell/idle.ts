import { useCallback, useEffect, useRef, useState } from 'react';
import { desktopApi } from '@/lib/desktop';

/** M21 US-M21-12 / US-M21-13: signed out after 30 idle minutes (Assumed). The API exposes no setting for it yet. */
export const DEFAULT_IDLE_MINUTES = 30;
/** The user is warned this long before the sign-out. */
export const IDLE_WARN_SECONDS = 60;
export const ACTIVITY_KEY = 'atol.lastActivity';

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

const readShared = (): number | null => {
  try {
    const v = Number(localStorage.getItem(ACTIVITY_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};
const writeShared = (ts: number) => {
  try {
    localStorage.setItem(ACTIVITY_KEY, String(ts));
  } catch {
    /* ignore */
  }
};

export interface IdleState {
  /** Seconds left before sign-out while the warning is showing, else null. */
  secondsLeft: number | null;
  /** "Stay signed in": counts as activity. */
  stay: () => void;
}

/**
 * Idle sign-out. Activity (mouse, keys, touch, scroll) in any tab of this browser is shared through
 * localStorage, so several tabs count as one session. A warning shows `warnSeconds` before the limit
 * and only the "Stay signed in" button (or activity in another tab) dismisses it. In the desktop shell
 * the OS idle time also counts, so a locked or sleeping PC signs out on time.
 */
export function useIdleLogout({
  minutes = DEFAULT_IDLE_MINUTES,
  warnSeconds = IDLE_WARN_SECONDS,
  onExpire,
}: {
  minutes?: number;
  warnSeconds?: number;
  onExpire: () => void;
}): IdleState {
  const limit = minutes * 60;
  const last = useRef(Date.now());
  const warning = useRef(false);
  const expired = useRef(false);
  const cb = useRef(onExpire);
  cb.current = onExpire;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const touch = useCallback(() => {
    last.current = Date.now();
    writeShared(last.current);
    warning.current = false;
    setSecondsLeft(null);
  }, []);

  useEffect(() => {
    expired.current = false;
    touch();
    const onActivity = () => {
      // while the warning shows, only the explicit button counts
      if (warning.current) return;
      if (Date.now() - last.current > 1000) touch();
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ACTIVITY_KEY || !e.newValue) return;
      last.current = Number(e.newValue);
      warning.current = false;
      setSecondsLeft(null);
    };
    window.addEventListener('storage', onStorage);
    const expire = () => {
      if (expired.current) return;
      expired.current = true;
      cb.current();
    };
    const tick = () => {
      const shared = readShared();
      if (shared && shared > last.current) last.current = shared;
      const idle = (Date.now() - last.current) / 1000;
      if (idle >= limit) return expire();
      if (idle >= limit - warnSeconds) {
        warning.current = true;
        setSecondsLeft(Math.max(1, Math.ceil(limit - idle)));
      }
    };
    const timer = setInterval(tick, 1000);
    const off = desktopApi()?.onIdle?.((sec) => {
      if (sec >= limit) expire();
    });
    return () => {
      clearInterval(timer);
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      window.removeEventListener('storage', onStorage);
      off?.();
    };
  }, [limit, warnSeconds, touch]);

  return { secondsLeft, stay: touch };
}
