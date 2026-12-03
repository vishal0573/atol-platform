// Stable API error codes (docs/architecture/03-api-spec.md §3). Declared once here and
// imported by the API, web and desktop. Clients localise from `err.<lowercased code>`.

export const ERROR_CODES = {
  // 400
  MALFORMED_JSON: 400,
  INVALID_QUERY: 400,
  INVALID_SORT: 400,
  IDEMPOTENCY_KEY_REQUIRED: 400,
  // 401
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  TOKEN_EXPIRED: 401,
  REFRESH_REUSED: 401,
  DEVICE_REVOKED: 401,
  OTP_INVALID: 401,
  OTP_EXPIRED: 401,
  // 403
  FORBIDDEN: 403,
  FIELD_NOT_ALLOWED: 403,
  ACCOUNT_LOCKED: 403,
  VENDOR_BLACKLISTED: 403,
  // 404
  NOT_FOUND: 404,
  // 409
  VERSION_CONFLICT: 409,
  DUPLICATE: 409,
  IDEMPOTENCY_IN_PROGRESS: 409,
  QUOTE_LOCKED: 409,
  ALREADY_ACKNOWLEDGED: 409,
  ROLE_IN_USE: 409,
  SYSTEM_ROLE_PROTECTED: 409,
  // org / masters / import business rules (ATOL-201..218)
  CONFIRMATION_REQUIRED: 409,
  DEPENDENCIES_EXIST: 409,
  BRANCH_HAS_EMPLOYEES: 409,
  LEVEL_IN_USE: 409,
  LEVEL_LOCKED: 422,
  REPORTING_LOOP: 422,
  DELEGATION_OVERLAP: 409,
  ALIAS_TAKEN: 409,
  SIMILAR_EXISTS: 409,
  PIN_NOT_FOUND: 404,
  IMPORT_HAS_ERRORS: 422,
  IMPORT_PREREQUISITE_MISSING: 422,
  IMPORT_FILE_INVALID: 422,
  // 410
  LINK_EXPIRED: 410,
  LINK_USED: 410,
  // 413 / 415
  FILE_TOO_LARGE: 413,
  FILE_TYPE_NOT_ALLOWED: 415,
  // 422
  VALIDATION_FAILED: 422,
  QUOTE_DEADLINE_PASSED: 422,
  REQUIREMENT_CLOSED: 422,
  BROKERS_NOT_ALLOWED_FOR_TYPE: 422,
  VEHICLE_BLACKLISTED: 422,
  DRIVER_BLACKLISTED: 422,
  MISSING_VEHICLE_DETAILS: 422,
  INVALID_STATE_TRANSITION: 422,
  IDEMPOTENCY_KEY_REUSED: 422,
  WA_WINDOW_CLOSED: 422,
  // 426
  APP_UPGRADE_REQUIRED: 426,
  // 429
  RATE_LIMITED: 429,
  OTP_THROTTLED: 429,
  // 5xx
  INTERNAL_ERROR: 500,
  PROVIDER_UNAVAILABLE: 503,
  AI_BUDGET_EXHAUSTED: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/** Field-level codes used in `errors[].code`. */
export const FIELD_ERROR_CODES = [
  'REQUIRED',
  'MIN',
  'MAX',
  'MIN_LENGTH',
  'MAX_LENGTH',
  'PATTERN',
  'ENUM',
  'UNIQUE',
  'INVALID_FORMAT',
] as const;

export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

export interface FieldError {
  field: string;
  code: FieldErrorCode | string;
  message: string;
  params?: Record<string, unknown>;
}

/** RFC 7807 problem body returned by every API error. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode | string;
  detail?: string;
  requestId?: string;
  /** Business-error parameters, e.g. `{ count }`, `{ users }`, `{ existing, id }`. */
  params?: Record<string, unknown>;
  errors?: FieldError[];
  retryable?: boolean;
}

/** i18n key for an error code: VALIDATION_FAILED -> err.validation_failed */
export function errorI18nKey(code: string): string {
  return `err.${code.toLowerCase()}`;
}

export function isProblemDetails(value: unknown): value is ProblemDetails {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ProblemDetails).code === 'string' &&
    typeof (value as ProblemDetails).status === 'number'
  );
}
