import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { vmsg } from '@/components/Form';
import i18n from '@/i18n';

/** Localised text of one server field error code (`val.<code>`), never the server's English text. */
export function fieldErrorText(code: string, params?: Record<string, unknown>): string {
  const key = `val.${code.toLowerCase()}`;
  return i18n.t(i18n.exists(key) ? key : 'val.server_generic', params);
}

export interface ServerErrorSummary {
  /** Text for a form-level alert: the business-rule message and/or every field error in words. */
  messages: string[];
  /** The error carries field errors that were attached to form fields. */
  hadFieldErrors: boolean;
}

/**
 * Put 422 field errors under their fields and return everything in words as well, so an error on
 * a field that has no control on screen (for example an attachment) is never lost.
 */
export function applyDemandErrors<T extends FieldValues>(
  form: UseFormReturn<T> | null,
  error: unknown,
): ServerErrorSummary {
  const err = toAppError(error);
  const messages: string[] = [];
  const fields = err.status === 422 ? err.fieldErrors : [];
  fields.forEach((fe, i) => {
    const key = `val.${fe.code.toLowerCase()}`;
    const message = vmsg(i18n.exists(key) ? key : 'val.server_generic', fe.params);
    form?.setError(fe.field as FieldPath<T>, { type: 'server', message }, { shouldFocus: i === 0 });
    messages.push(fieldErrorText(fe.code, fe.params));
  });
  if (!fields.length || err.code !== 'VALIDATION_FAILED') messages.unshift(errorMessage(err));
  return { messages: [...new Set(messages)], hadFieldErrors: fields.length > 0 };
}
