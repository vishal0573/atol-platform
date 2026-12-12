import { app } from 'electron';
import * as Sentry from '@sentry/electron/main';
import { scrubEvent } from './scrub';

/**
 * Main-process crash/exception reporting (native crashes + main exceptions). Off when SENTRY_DSN is
 * empty. Renderer JS errors are reported by the bundled web app's own @sentry/react, so the renderer
 * SDK is deliberately not initialised here (no double reporting).
 */
export function initSentry(channel: string, configDsn?: string): boolean {
  const dsn = (process.env.SENTRY_DSN?.trim() || configDsn?.trim()) ?? '';
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: channel,
    // PII (IP, user) is off by default in the Electron SDK; scrubEvent also strips user/request data.
    release: `atol-desktop@${app.getVersion()}`,
    tracesSampleRate: 0,
    beforeSend: (event) => scrubEvent(event),
  });
  return true;
}
