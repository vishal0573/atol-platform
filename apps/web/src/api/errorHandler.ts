import { errorI18nKey } from '@atol/shared';
import i18n from '@/i18n';
import { notify } from '@/app/notify';
import { useAuthStore } from '@/stores/authStore';
import { toAppError, type AppError } from './problem';

const DEDUPE_MS = 4000;
const recent = new Map<string, number>();

/** Localised message for an error: err.<code> from i18n, then server `detail`, then generic. */
export function errorMessage(err: AppError): string {
  const key = errorI18nKey(err.code);
  if (i18n.exists(key)) {
    // `count` drives the singular/plural variants (err.<code>_one / _other); ROLE_IN_USE reports `users`
    const raw = err.params['count'] ?? err.params['users'];
    const count = typeof raw === 'number' ? raw : undefined;
    return i18n.t(key, { ...err.params, ...(count === undefined ? {} : { count }) });
  }
  if (err.status >= 500 || err.status === 0) return i18n.t('err.internal_error');
  return err.detail ?? i18n.t('err.unknown');
}

/** True when the error is shown by the form itself (422 with field errors). */
export const isFormHandled = (err: AppError): boolean =>
  err.status === 422 && err.fieldErrors.length > 0;

/** Show a translated toast for an API error. Duplicates (same code) within a few seconds are suppressed. */
export function handleApiError(e: unknown, opts: { silent?: boolean } = {}): AppError {
  const err = toAppError(e);
  if (opts.silent || isFormHandled(err)) return err;
  // Session end is announced once by the auth flow (redirect to login).
  if (err.status === 401) return err;
  // The temporary password is still in force: the guard swaps in the change-password screen.
  if (err.code === 'PASSWORD_CHANGE_REQUIRED') {
    const { me, setMe } = useAuthStore.getState();
    if (me && !me.mustChangePassword) setMe({ ...me, mustChangePassword: true });
    return err;
  }
  // Always answered by a confirmation modal at the call site, never by a toast.
  if (err.code === 'CONFIRMATION_REQUIRED') return err;

  const now = Date.now();
  const last = recent.get(err.code);
  if (last !== undefined && now - last < DEDUPE_MS) return err;
  recent.set(err.code, now);

  const text = errorMessage(err);
  const suffix = err.requestId
    ? ` (${i18n.t('state.error.request_id', { id: err.requestId })})`
    : '';
  notify.error(`${text}${err.status >= 500 ? suffix : ''}`, `err-${err.code}`);
  return err;
}

/** Test helper. */
export function resetErrorDedupe(): void {
  recent.clear();
}
