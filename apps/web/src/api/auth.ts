import type { AxiosAuthRefreshRequestConfig } from 'axios-auth-refresh';
import { api, getDeviceId, refreshAccessToken, refreshTokenStore } from './axios';
import { useAuthStore, type Me } from '@/stores/authStore';

export interface LoginInput {
  identifier: string;
  password: string;
}

interface LoginResponse {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  user?: Me;
  requires2fa?: boolean;
  challengeId?: string;
}

const isDesktop = (): boolean => typeof window !== 'undefined' && 'atolDesktop' in window;

/** API contract: `platform` is the OS family, `appFlavor` the client app. */
const clientInfo = () =>
  isDesktop()
    ? ({ platform: 'WINDOWS', appFlavor: 'desktop' } as const)
    : ({ platform: 'WEB', appFlavor: 'web' } as const);

export async function fetchMe(): Promise<Me> {
  const { data } = await api.get<Me>('/me');
  return data;
}

/** POST /auth/login then GET /me so the shell has permissions. */
export async function login(input: LoginInput): Promise<void> {
  const { data } = await api.post<LoginResponse>(
    '/auth/login',
    { ...input, deviceId: getDeviceId(), ...clientInfo() },
    { skipAuthRefresh: true } as AxiosAuthRefreshRequestConfig,
  );
  if (data.refreshToken) refreshTokenStore.set(data.refreshToken);
  useAuthStore.getState().setAuthenticated(data.accessToken, data.user ?? null);
  const me = await fetchMe();
  useAuthStore.getState().setMe(me);
}

let restoring: Promise<void> | null = null;

/** On page load: try the refresh cookie/token, then load /me. Ends in `authenticated` or `anonymous`. */
export function restoreSession(): Promise<void> {
  restoring ??= (async () => {
    try {
      await refreshAccessToken();
      useAuthStore.getState().setMe(await fetchMe());
    } catch {
      useAuthStore.getState().clear();
    } finally {
      restoring = null;
    }
  })();
  return restoring;
}

/** POST /me/password (204): clears the must-change flag and signs out the other devices. */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await api.post('/me/password', input);
  useAuthStore.getState().setMe(await fetchMe());
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout', { refreshToken: refreshTokenStore.get() ?? undefined }, {
      skipAuthRefresh: true,
    } as AxiosAuthRefreshRequestConfig);
  } finally {
    refreshTokenStore.set(null);
    useAuthStore.getState().clear();
  }
}

export interface PasswordForgotResult {
  challengeId: string;
  resendAfterSec: number;
  expiresInSec: number;
}

const noRefresh = { skipAuthRefresh: true } as AxiosAuthRefreshRequestConfig;

/** POST /auth/password/forgot: always 200, the same shape for every identifier (no account enumeration). */
export async function requestPasswordReset(identifier: string): Promise<PasswordForgotResult> {
  const { data } = await api.post<PasswordForgotResult>(
    '/auth/password/forgot',
    { identifier },
    noRefresh,
  );
  return data;
}

/** POST /auth/password/reset: 204 on success; every session of the user is ended server-side. */
export async function resetPassword(input: {
  identifier: string;
  code: string;
  newPassword: string;
}): Promise<void> {
  await api.post('/auth/password/reset', input, noRefresh);
}
