import type { Language } from '../shared';

/** Pure security helpers (no electron import) so they are unit-testable. */

/** Origin of the packaged app. Standard+secure custom scheme, served from bundled files. */
export const APP_SCHEME = 'atol';
export const APP_HOST = 'app';
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

/** External links the shell will hand to the default browser. Only http(s), no credentials. */
export function isAllowedExternalUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password) return false;
  return u.hostname.length > 0;
}

/** Node reports `null` as the origin of non-special schemes (atol://), so compare scheme + host. */
export function originOf(raw: string): string {
  const u = new URL(raw);
  return `${u.protocol}//${u.host}`;
}

/** True when `raw` is on the app origin (the only place the window may navigate). */
export function isAppNavigation(raw: string, appOrigin: string): boolean {
  try {
    return originOf(raw) === appOrigin;
  } catch {
    return false;
  }
}

/** Deep links are in-app paths only: `/x/y?z`, never `//host`, `\\`, or a scheme. */
export function isSafeDeepLink(link: unknown): link is string {
  if (typeof link !== 'string' || link.length === 0 || link.length > 500) return false;
  if (!link.startsWith('/') || link.startsWith('//') || link.includes('\\')) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(link)) return false;
  return true;
}

export interface SenderInfo {
  /** `event.senderFrame.url` (falls back to the contents url). */
  url: string | undefined;
  /** True for the top-level frame of our main window. */
  isMainFrame: boolean;
  /** True when sender's webContents is our main window's. */
  isMainWindow: boolean;
}

/** IPC calls are accepted only from the top frame of the main window on the app origin. */
export function isTrustedSender(s: SenderInfo, appOrigin: string): boolean {
  if (!s.isMainWindow || !s.isMainFrame || !s.url) return false;
  return isAppNavigation(s.url, appOrigin);
}

export const isLanguage = (v: unknown): v is Language => v === 'en' || v === 'hi';

/**
 * Strict CSP for the packaged app. `connect` lists the API/socket origins explicitly.
 * AntD injects inline styles, hence style-src 'unsafe-inline' (scripts stay strict).
 */
export const SENTRY_CONNECT_ORIGINS = [
  'https://*.ingest.sentry.io',
  'https://*.ingest.de.sentry.io',
];

export function buildCsp(opts: { connectOrigins: string[]; dev?: boolean }): string {
  const connect = ["'self'", ...opts.connectOrigins, ...SENTRY_CONNECT_ORIGINS].join(' ');
  const script = opts.dev ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self'";
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
  ].join('; ');
}

/** Resolve a request pathname to a file inside `root`, rejecting traversal. Returns relative path. */
export function safeRelativePath(pathname: string): string | null {
  let p: string;
  try {
    p = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (p.includes('\0') || p.includes('\\')) return null;
  const parts = p.split('/').filter((s) => s.length > 0);
  if (parts.some((s) => s === '..' || s === '.')) return null;
  return parts.join('/');
}
