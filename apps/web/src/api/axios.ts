import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import createAuthRefreshInterceptor from 'axios-auth-refresh';
import { currentLanguage } from '@/i18n';
import { useAuthStore } from '@/stores/authStore';
import { toAppError } from './problem';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? '0.1.0';

// Refresh token handling (docs/architecture/10 s3.2, 03 s6.1): the API sets an httpOnly `atol_rt` cookie for
// requests carrying `X-Client: web` and never returns the token to JavaScript. Nothing is stored in web storage.
// Exception: the desktop app loaded from bundled files (app://atol) is cross-site to the API, so a SameSite=Strict
// cookie cannot work; it omits X-Client, gets the token in the body and keeps it in memory only.
let memoryRefreshToken: string | null = null;
const cookieMode = (): boolean =>
  typeof window === 'undefined' || !window.atolDesktop || window.atolDesktop.socketUrl === null;

export const refreshTokenStore = {
  get: (): string | null => memoryRefreshToken,
  set: (v: string | null): void => {
    memoryRefreshToken = v;
  },
};

const DEVICE_KEY = 'atol.deviceId';

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'web-anonymous';
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20_000,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  config.headers.set('Accept-Language', currentLanguage());
  config.headers.set('X-Device-Id', getDeviceId());
  config.headers.set('X-App-Version', APP_VERSION);
  if (cookieMode()) config.headers.set('X-Client', 'web');
  config.headers.set('X-Request-Id', crypto.randomUUID());
  return config;
});

/** Add a stable Idempotency-Key to a mutating request (doc 10 s3.2). Reuse the same key on retry. */
export function withIdempotencyKey(
  key: string,
  config: AxiosRequestConfig = {},
): AxiosRequestConfig {
  return { ...config, headers: { ...(config.headers ?? {}), 'Idempotency-Key': key } };
}

// Bare client for the refresh call: no interceptors, so it can never recurse.
const bare = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20_000,
  headers: cookieMode() ? { 'X-Client': 'web' } : {},
});

interface TokenPair {
  accessToken: string;
  refreshToken?: string;
}

/** Exchange the refresh credential for a new access token. Throws if it fails. */
export async function refreshAccessToken(): Promise<string> {
  const res = await bare.post<TokenPair>('/auth/refresh', {
    refreshToken: refreshTokenStore.get() ?? undefined,
    deviceId: getDeviceId(),
  });
  useAuthStore.getState().setAccessToken(res.data.accessToken);
  if (res.data.refreshToken) refreshTokenStore.set(res.data.refreshToken);
  return res.data.accessToken;
}

/** Codes where a refresh cannot help: do not retry. */
const NO_REFRESH_CODES = new Set([
  'INVALID_CREDENTIALS',
  'REFRESH_REUSED',
  'DEVICE_REVOKED',
  'ACCOUNT_LOCKED',
]);

/** Single-flight 401 refresh (axios-auth-refresh): concurrent 401s share one refresh, then retry once. */
createAuthRefreshInterceptor(
  api,
  async (failed) => {
    try {
      const token = await refreshAccessToken();
      failed.response!.config.headers.set('Authorization', `Bearer ${token}`);
    } catch (e) {
      // Refresh failed: end the session. RequireAuth reacts to `anonymous` and redirects to /login?next=...
      useAuthStore.getState().clear();
      refreshTokenStore.set(null);
      throw e;
    }
  },
  {
    statusCodes: [401],
    pauseInstanceWhileRefreshing: true,
    shouldRefresh: (error) => {
      const code = (error.response?.data as { code?: string } | undefined)?.code;
      return !(code && NO_REFRESH_CODES.has(code));
    },
  },
);

// Registered AFTER the refresh interceptor so it sees the final error only.
api.interceptors.response.use(
  (r) => r,
  (error: unknown) => Promise.reject(toAppError(error)),
);
