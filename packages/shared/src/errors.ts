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
  WEBHOOK_SIGNATURE_INVALID: 401,
  // 403
  FORBIDDEN: 403,
  FIELD_NOT_ALLOWED: 403,
  ACCOUNT_LOCKED: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  VENDOR_BLACKLISTED: 403,
  ROLE_SELF_EDIT_FORBIDDEN: 403,
  PRIVILEGE_ESCALATION_FORBIDDEN: 403,
  SELF_APPROVAL_FORBIDDEN: 403,
  APPROVER_NOT_ELIGIBLE: 403,
  // 404
  NOT_FOUND: 404,
  // 409
  VERSION_CONFLICT: 409,
  DUPLICATE: 409,
  IDEMPOTENCY_IN_PROGRESS: 409,
  QUOTE_LOCKED: 409,
  ALREADY_ACKNOWLEDGED: 409,
  BLACKLIST_ENTRY_OPEN: 409,
  APPROVAL_PENDING: 409,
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
  TEMPLATE_NOT_APPROVED: 422,
  TEMPLATE_VARIABLE_MISSING: 422,
  WA_NO_CONSENT: 422,
  EXPORT_TOO_LARGE: 422,
  // 426
  APP_UPGRADE_REQUIRED: 426,
  // 429
  RATE_LIMITED: 429,
  OTP_THROTTLED: 429,
  ESCALATION_LIMIT_REACHED: 429,
  EXPORT_LIMIT_REACHED: 429,
  // 5xx
  INTERNAL_ERROR: 500,
  PROVIDER_UNAVAILABLE: 503,
  AI_BUDGET_EXHAUSTED: 503,
  AI_DISABLED: 503,
  AI_NOT_CONSENTED: 422,
  AI_OUTPUT_INVALID: 503,
  MAILBOX_NOT_CONNECTED: 422,
  EMAIL_DOMAIN_NOT_ALLOWED: 422,
  LANGUAGE_NOT_SUPPORTED: 422,
  DRAFT_ALREADY_SENT: 409,
  SIGNED_URL_INVALID: 403,
  MAPS_DAILY_CAP_REACHED: 429,
  AI_QUESTION_REFUSED: 422,
  AUDIENCE_EMPTY: 422,
  LEGACY_TOKEN_NOT_FOUND: 404,
  LEGACY_TOKEN_UNUSABLE: 409,
  LEGACY_DISABLED: 409,
  LEGACY_SYNC_NOT_RETRYABLE: 409,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

/**
 * Field-level codes used in `errors[].code` (API `errors.json` "fields"). Localised on web as
 * `val.<lowercased code>`; `pnpm i18n:check` fails when this list, the API catalogue and the
 * web/mobile texts drift. FIELD_NOT_ALLOWED is also a business code (403) above.
 */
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
  'UNKNOWN_FIELD',
  'REF_NOT_FOUND',
  'REF_INACTIVE',
  'NOT_MARKETING',
  'NOT_OPERATIONS',
  'SAME_VALUE',
  'INVALID_RANGE',
  'INVALID_MOBILE',
  'INVALID_GSTIN',
  'INVALID_PIN',
  'MOBILE_TAKEN',
  'DUPLICATE_IN_FILE',
  'LEVEL_OFF',
  'REQUIRED_FOR_SCOPE',
  'INVALID_TIME',
  'INVALID_DATE_RANGE',
  'OVERLAP',
  'MANAGER_NOT_SENIOR',
  'SAME_BRANCH_REQUIRED',
  'MOBILE_TAKEN_BY',
  'INVALID_REG_NO',
  'LINK_INVALID_TYPES',
  'ROUTE_REQUIRED',
  'ONE_PRIMARY',
  'AT_LEAST_ONE',
  'REASON_REQUIRED',
  'OWNER_REQUIRED',
  'INVALID_OWNER_TYPE',
  'HOME_BRANCH_REQUIRED',
  'NOT_OWN_FLEET',
  'RANGE_TOO_LONG',
  'DURATION_NEEDS_CONTRACT_OR_RFQ',
  'CONTRACT_NEEDS_DURATION',
  'TOO_MANY_LINES',
  'SINGLE_ONE_LINE',
  'SINGLE_QTY_TOO_HIGH',
  'LOADING_TIME_PASSED',
  'AVAILABLE_FROM_OUT_OF_RANGE',
  'ATTACHMENT_REQUIRED',
  'CANNOT_CHANGE_AFTER_POST',
  'QTY_BELOW_ALLOCATED',
  'QUOTE_AFTER_DEADLINE',
  'DEADLINE_IN_PAST',
  'QTY_EXCEEDS_REQUIRED',
  'SOURCE_MISMATCH',
  'QUOTE_FULLY_USED',
  'VENDOR_NOT_RECIPIENT',
  'ONE_VEHICLE_PER_LINE',
  'VEHICLE_NOT_AVAILABLE',
  'NO_QUOTE_YET',
  'RATE_SENT_IN_FUTURE',
  'RATE_SENT_BEFORE_QUOTE',
  'SCHEDULE_NOT_FUTURE',
  'SCHEDULE_AFTER_LOADING',
  'REASON_TYPE_MISMATCH',
  'LINE_IN_USE',
  'QTY_EXCEEDS_REMAINING',
  'NOT_ENQUIRY_LINE',
  'NEEDS_LOADING_TIME',
  'DUPLICATE_REASON',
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
