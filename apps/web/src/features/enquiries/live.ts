import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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
  return `${configured ?? window.location.origin}/live`;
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
