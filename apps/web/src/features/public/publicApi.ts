import axios from 'axios';
import { currentLanguage } from '@/i18n';
import { toAppError, type AppError } from '@/api/problem';

/**
 * Client for the token-in-the-URL endpoints (`/public/...`). Deliberately separate from the staff client:
 * no Authorization header, no cookies, no 401 refresh and no redirect to /login. The token in the path is the
 * only credential, and a logged-in user's session is never sent to these links.
 */
export const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  withCredentials: false,
  timeout: 20_000,
  headers: { Accept: 'application/json' },
});

publicApi.interceptors.request.use((config) => {
  config.headers.set('Accept-Language', currentLanguage());
  config.headers.set('X-Request-Id', crypto.randomUUID());
  return config;
});

publicApi.interceptors.response.use(
  (r) => r,
  (error: unknown) => Promise.reject(toAppError(error)),
);

/** What the page should show when a public call fails. */
export type LinkProblem = 'invalid' | 'expired' | 'used' | 'closed' | 'network' | 'error';

export function classifyLinkError(e: unknown): LinkProblem {
  const err: AppError = toAppError(e);
  switch (err.code) {
    case 'NOT_FOUND':
      return 'invalid';
    case 'LINK_EXPIRED':
      return 'expired';
    case 'LINK_USED':
      return 'used';
    case 'REQUIREMENT_CLOSED':
    case 'QUOTE_DEADLINE_PASSED':
      return 'closed';
    case 'NETWORK_ERROR':
    case 'TIMEOUT':
      return 'network';
    default:
      return err.status === 0 ? 'network' : 'error';
  }
}

/** Failures where asking the same question again can succeed. */
export const isRetryableProblem = (p: LinkProblem): boolean => p === 'network' || p === 'error';

export interface QuoteLinkSummary {
  number: string;
  origin: string;
  destination: string;
  vehicleType: string;
  qty: number;
  deadlineAt: string | null;
  expiresAt: string;
  language: 'en' | 'hi';
}

export interface FeedbackLinkInfo {
  placementNumber: string;
  route: string;
  client: string;
  expiresAt: string;
}
