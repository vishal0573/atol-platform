/** Where the shell loads the portal from. Dev default is the Vite dev server (apps/web). */
export const DEFAULT_APP_URL = 'http://localhost:5173';

export function resolveAppUrl(): URL {
  const raw = process.env.DESKTOP_APP_URL?.trim() || DEFAULT_APP_URL;
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`DESKTOP_APP_URL must be http(s), got ${url.protocol}`);
  }
  return url;
}

export const isDev = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';

export const MIN_WINDOW = { width: 1280, height: 720 } as const;
