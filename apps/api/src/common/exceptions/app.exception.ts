import { ERROR_CODES, ErrorCode } from '@atol/shared';

/** A field-level problem before localisation (message is produced by the exception filter). */
export interface RawFieldError {
  field: string;
  code: string;
  params?: Record<string, unknown>;
}

export interface AppExceptionOptions {
  /** Overrides the localised `detail` (use sparingly: prefer codes + params). */
  detail?: string;
  errors?: RawFieldError[];
  headers?: Record<string, string>;
}

/**
 * The one exception type thrown by application and domain code.
 * `code` comes from `@atol/shared` ERROR_CODES (stable machine key); the HTTP status is derived from it.
 * The global filter renders it as RFC 7807 problem+json localised from `Accept-Language`.
 */
export class AppException extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    readonly params?: Record<string, unknown>,
    readonly options: AppExceptionOptions = {},
  ) {
    super(code);
    this.name = 'AppException';
    this.status = ERROR_CODES[code];
  }
}
