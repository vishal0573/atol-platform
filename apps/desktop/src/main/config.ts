import { app } from 'electron';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppInfo } from '../shared';

export type Channel = AppInfo['channel'];

interface ChannelConfig {
  apiBaseUrl: string;
  socketUrl: string;
  updateUrl: string;
  /** Optional; empty/absent = error reporting off. SENTRY_DSN env overrides. */
  sentryDsn?: string;
}

/** Shipped placeholders (resources/channels.json). Real hosts come from env/deploy config, never git. */
function readChannels(): Record<Channel, ChannelConfig> {
  const file = app.isPackaged
    ? join(process.resourcesPath, 'channels.json')
    : join(__dirname, '../../resources/channels.json');
  return JSON.parse(readFileSync(file, 'utf8')) as Record<Channel, ChannelConfig>;
}

/** Channel = ATOL_CHANNEL, else the version pre-release tag (1.0.1-staging.2), else stable. */
export function resolveChannel(version = app.getVersion()): Channel {
  const env = process.env.ATOL_CHANNEL?.trim();
  if (env === 'staging' || env === 'stable') return env;
  return /-staging(\.|$)/.test(version) ? 'staging' : 'stable';
}

export function resolveChannelConfig(): ChannelConfig & { channel: Channel } {
  const channel = resolveChannel();
  const base = readChannels()[channel];
  return {
    channel,
    apiBaseUrl: process.env.ATOL_API_BASE_URL?.trim() || base.apiBaseUrl,
    socketUrl: process.env.ATOL_SOCKET_URL?.trim() || base.socketUrl,
    updateUrl: process.env.ATOL_UPDATE_URL?.trim() || base.updateUrl,
    sentryDsn: process.env.SENTRY_DSN?.trim() || base.sentryDsn,
  };
}

/**
 * Remote mode: DESKTOP_APP_URL set (dev server or a hosted portal). Otherwise the packaged
 * web build is served from the bundled files via the atol:// protocol.
 */
export function resolveRemoteUrl(): URL | null {
  const raw = process.env.DESKTOP_APP_URL?.trim();
  if (!raw) return null;
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`DESKTOP_APP_URL must be http(s), got ${url.protocol}`);
  }
  return url;
}

/** Directory holding the web build (apps/web/dist copied to resources/web by `build:web`). */
export function webRoot(): string {
  return (
    process.env.ATOL_WEB_ROOT?.trim() ||
    (app.isPackaged ? join(process.resourcesPath, 'web') : join(__dirname, '../../resources/web'))
  );
}

export const MIN_WINDOW = { width: 1100, height: 680 } as const;
export const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;
