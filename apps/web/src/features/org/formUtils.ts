import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { errorMessage } from '@/api/errorHandler';
import { AppError, toAppError } from '@/api/problem';
import i18n from '@/i18n';

/**
 * Business errors such as 409 DUPLICATE carry `errors[]` too. Treat them as field errors so the
 * localised message appears under the field (design 10 s5), keeping the original status otherwise.
 */
export function promoteFieldErrors(e: unknown): unknown {
  const err = toAppError(e);
  if (err.fieldErrors.length > 0 && err.status !== 422 && err.status < 500) {
    return new AppError({
      status: 422,
      code: err.code,
      detail: err.detail,
      requestId: err.requestId,
      fieldErrors: err.fieldErrors,
    });
  }
  return e;
}

/** Wrap a submit handler so thrown business errors with field details land under the field. */
export function withFieldErrors<V>(fn: (v: V) => Promise<unknown>): (v: V) => Promise<unknown> {
  return async (v) => {
    try {
      return await fn(v);
    } catch (e) {
      throw promoteFieldErrors(e);
    }
  };
}

/** India phone (mobile or landline with STD code), parsed with libphonenumber-js. */
export function isIndianPhone(value: string): boolean {
  const p = parsePhoneNumberFromString(value.trim(), 'IN');
  return !!p && p.country === 'IN' && p.isValid();
}

/** Show an API phone ("919811100099") the way staff type it. */
export function phoneForInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : value;
}

/** Display phone as `98765 43210` (design 04 s2.1). */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return '';
  const d = phoneForInput(value).replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : phoneForInput(value);
}

/** One readable, localised line for an API error: field errors first (`val.*`), else `err.*`. */
export function describeError(e: unknown): string {
  const err = toAppError(e);
  if (err.fieldErrors.length > 0) {
    return err.fieldErrors
      .map((f) => {
        const key = `val.${f.code.toLowerCase()}`;
        return i18n.exists(key) ? i18n.t(key, f.params) : i18n.t('val.server_generic');
      })
      .join(' ');
  }
  return errorMessage(err);
}
