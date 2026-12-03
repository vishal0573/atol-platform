import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/authStore';
import { demandKeys } from './api';

/**
 * Socket.IO `/live` client (doc 03 s7). One shared connection for every demand screen. Events are
 * hints: they invalidate the enquiry / placement queries, REST stays the truth. While the socket
 * is down `connected` is false and screens fall back to polling (POLL_MS) so nothing goes stale.
 */
let socket: Socket | null = null;
let users = 0;
const listeners = new Set<(connected: boolean) => void>();

function wsUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  // Desktop shell serving the bundled build has no API origin of its own: it passes the channel socket URL.
  const desktop = window.atolDesktop?.socketUrl;
  return `${desktop ?? configured ?? window.location.origin}/live`;
}

function open(): Socket {
  if (socket) return socket;
  socket = io(wsUrl(), {
    transports: ['websocket'],
    // function form: a refreshed access token is used on every reconnect
    auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
    reconnectionDelayMax: 15_000,
  });
  socket.on('connect', () => listeners.forEach((l) => l(true)));
  socket.on('disconnect', () => listeners.forEach((l) => l(false)));
  socket.on('connect_error', () => listeners.forEach((l) => l(false)));
  return socket;
}

export const REQUIREMENT_EVENTS = [
  'requirement.created',
  'requirement.updated',
  'requirement.status',
  'allocation.updated',
] as const;

/**
 * Invalidate demand queries on enquiry / placement events. Returns `connected` so a screen can
 * poll only while the socket is down.
 */
export function useRequirementLive(): { connected: boolean } {
  const qc = useQueryClient();
  const token = useAuthStore((s) => s.accessToken);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token || typeof WebSocket === 'undefined') return;
    const s = open();
    users += 1;
    setConnected(s.connected);
    const on = (c: boolean) => setConnected(c);
    listeners.add(on);
    const refresh = (payload?: { kind?: string }) => {
      const key = payload?.kind === 'placement' ? demandKeys.placements : demandKeys.enquiries;
      void qc.invalidateQueries({ queryKey: key });
    };
    const onAlloc = () => void qc.invalidateQueries({ queryKey: demandKeys.placements });
    const onConnect = () => {
      // always refetch after a reconnect: events may have been missed
      void qc.invalidateQueries({ queryKey: demandKeys.enquiries });
      void qc.invalidateQueries({ queryKey: demandKeys.placements });
    };
    s.on('requirement.created', refresh);
    s.on('requirement.updated', refresh);
    s.on('requirement.status', refresh);
    s.on('allocation.updated', onAlloc);
    s.on('connect', onConnect);
    if (!s.connected) s.connect();
    return () => {
      listeners.delete(on);
      s.off('requirement.created', refresh);
      s.off('requirement.updated', refresh);
      s.off('requirement.status', refresh);
      s.off('allocation.updated', onAlloc);
      s.off('connect', onConnect);
      users -= 1;
      if (users === 0) {
        s.disconnect();
        socket = null;
      }
    };
  }, [token, qc]);

  return { connected };
}

type Handler = (payload: never) => void;

/**
 * Subscribe any screen to named socket events on the shared `/live` connection (tasks, WhatsApp,
 * notifications). Handlers are hints: callers invalidate queries, REST stays the truth. `onConnect`
 * runs after every (re)connect so missed events are recovered.
 */
export function useLiveEvents(
  handlers: Record<string, Handler>,
  onConnect?: () => void,
): { connected: boolean } {
  const token = useAuthStore((s) => s.accessToken);
  const [connected, setConnected] = useState(false);
  const ref = useRef({ handlers, onConnect });
  ref.current = { handlers, onConnect };
  const names = Object.keys(handlers).sort().join('|');

  useEffect(() => {
    if (!token || typeof WebSocket === 'undefined') return;
    const s = open();
    users += 1;
    setConnected(s.connected);
    const on = (c: boolean) => setConnected(c);
    listeners.add(on);
    const subs = names
      .split('|')
      .filter(Boolean)
      .map((name) => {
        const fn = (p: unknown) =>
          (ref.current.handlers[name] as ((x: unknown) => void) | undefined)?.(p);
        s.on(name, fn);
        return [name, fn] as const;
      });
    const onC = () => ref.current.onConnect?.();
    s.on('connect', onC);
    if (!s.connected) s.connect();
    return () => {
      listeners.delete(on);
      subs.forEach(([name, fn]) => s.off(name, fn));
      s.off('connect', onC);
      users -= 1;
      if (users === 0) {
        s.disconnect();
        socket = null;
      }
    };
  }, [token, names]);

  return { connected };
}

/**
 * Join one requirement room (`requirement:<kind>:<id>`) on the shared connection while a screen is open. Quote events go
 * only to that room (staff in scope may join it); it is re-joined after every reconnect and left on unmount.
 */
export function useLiveRoom(room: string | null): void {
  const token = useAuthStore((s) => s.accessToken);
  useEffect(() => {
    if (!room || !token || typeof WebSocket === 'undefined') return;
    const s = open();
    users += 1;
    const join = () => void s.emit('join', { room });
    if (s.connected) join();
    s.on('connect', join);
    if (!s.connected) s.connect();
    return () => {
      s.off('connect', join);
      if (s.connected) s.emit('leave', { room });
      users -= 1;
      if (users === 0) {
        s.disconnect();
        socket = null;
      }
    };
  }, [room, token]);
}
