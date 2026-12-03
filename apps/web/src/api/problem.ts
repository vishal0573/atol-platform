import { AxiosError } from 'axios';
import { isProblemDetails, type FieldError } from '@atol/shared';

/** Normalised API error (doc 10 s3.2). */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
  readonly requestId?: string;
  readonly fieldErrors: FieldError[];
  /** Business-error parameters from the problem body (counts, existing record name/id). */
  readonly params: Record<string, unknown>;
  readonly retryable: boolean;

  constructor(init: {
    status: number;
    code: string;
    detail?: string;
    requestId?: string;
    fieldErrors?: FieldError[];
    params?: Record<string, unknown>;
    retryable?: boolean;
  }) {
    super(init.detail ?? init.code);
    this.name = 'AppError';
    this.status = init.status;
    this.code = init.code;
    this.detail = init.detail;
    this.requestId = init.requestId;
    this.fieldErrors = init.fieldErrors ?? [];
    this.params = init.params ?? {};
    this.retryable = init.retryable ?? false;
  }
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError;

/** Convert any thrown value into an AppError (RFC 7807 body, network error or unknown). */
export function toAppError(e: unknown): AppError {
  if (isAppError(e)) return e;
  if (e instanceof AxiosError) {
    const data: unknown = e.response?.data;
    if (isProblemDetails(data)) {
      return new AppError({
        status: data.status,
        code: data.code,
        detail: data.detail,
        requestId: data.requestId,
        fieldErrors: data.errors,
        params: data.params,
        retryable: data.retryable,
      });
    }
    if (e.response) {
      return new AppError({
        status: e.response.status,
        code: e.response.status >= 500 ? 'INTERNAL_ERROR' : 'UNKNOWN',
        retryable: e.response.status >= 500,
      });
    }
    if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') {
      return new AppError({ status: 0, code: 'TIMEOUT', retryable: true });
    }
    return new AppError({ status: 0, code: 'NETWORK_ERROR', retryable: true });
  }
  return new AppError({ status: 0, code: 'UNKNOWN' });
}
