import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ERROR_CODES, ErrorCode, FieldError } from '@atol/shared';
import { AppException, RawFieldError } from '../exceptions/app.exception';
import { captureServerError } from '../monitoring/sentry';

export type Lang = 'en' | 'hi';

/** Minimal translate port so the filter can be unit tested without nestjs-i18n. */
export interface Translator {
  translate(key: string, options: { lang: string; args?: Record<string, unknown> }): string;
}

export interface NormalizedError {
  status: number;
  code: ErrorCode;
  params?: Record<string, unknown>;
  detail?: string;
  errors?: RawFieldError[];
  headers?: Record<string, string>;
  /** Internal error to log (only for 5xx). */
  cause?: unknown;
}

const PROBLEM_BASE = 'https://api.atol.example/problems/';

export function problemType(code: string): string {
  return PROBLEM_BASE + code.toLowerCase().replace(/_/g, '-');
}

/** Picks en/hi from an Accept-Language header (q-values honoured); default en. */
export function pickLang(header: string | undefined): Lang {
  if (!header) return 'en';
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...rest] = part.trim().split(';');
      const q = Number(rest.find((r) => r.trim().startsWith('q='))?.split('=')[1] ?? 1);
      return { lang: tag.toLowerCase().split('-')[0] ?? '', q: Number.isNaN(q) ? 0 : q, index };
    })
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return ranked.find((r) => r.lang === 'hi' || r.lang === 'en')?.lang === 'hi' ? 'hi' : 'en';
}

function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 413:
      return 'FILE_TOO_LARGE';
    case 415:
      return 'FILE_TYPE_NOT_ALLOWED';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'PROVIDER_UNAVAILABLE';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'INVALID_QUERY';
  }
}

function prismaTargetFields(meta: unknown): string[] {
  const target = (meta as { target?: unknown } | undefined)?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === 'string') return [target];
  return [];
}

/** Maps any thrown value to a code/status. Pure; exported for tests. */
export function normalizeException(exception: unknown): NormalizedError {
  if (exception instanceof AppException) {
    return {
      status: exception.status,
      code: exception.code,
      params: exception.params,
      detail: exception.options.detail,
      errors: exception.options.errors,
      headers: exception.options.headers,
    };
  }

  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002') {
      const errors = prismaTargetFields(exception.meta).map((field) => ({ field, code: 'UNIQUE' }));
      return { status: 409, code: 'DUPLICATE', errors };
    }
    if (exception.code === 'P2025') return { status: 404, code: 'NOT_FOUND' };
    if (exception.code === 'P2003') {
      const field = String(
        (exception.meta as { field_name?: unknown } | undefined)?.field_name ?? '',
      );
      return {
        status: 422,
        code: 'VALIDATION_FAILED',
        errors: field ? [{ field, code: 'INVALID_FORMAT' }] : undefined,
      };
    }
    return { status: 500, code: 'INTERNAL_ERROR', cause: exception };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();
    const body = typeof response === 'object' ? (response as Record<string, unknown>) : {};
    const headers: Record<string, string> = {};
    // @nestjs/throttler reports Retry-After through the response; keep a hint when present.
    if (status === 429 && typeof body['retryAfter'] === 'number')
      headers['Retry-After'] = String(body['retryAfter']);
    return {
      status,
      code: codeForStatus(status),
      headers,
      cause: status >= 500 ? exception : undefined,
    };
  }

  // body-parser errors (malformed JSON, payload too large) are plain errors with `type`/`status`.
  const err = exception as { type?: string; status?: number; statusCode?: number } | null;
  if (err && typeof err === 'object') {
    if (err.type === 'entity.parse.failed') return { status: 400, code: 'MALFORMED_JSON' };
    if (err.type === 'entity.too.large') return { status: 413, code: 'FILE_TOO_LARGE' };
  }

  return { status: 500, code: 'INTERNAL_ERROR', cause: exception };
}

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  requestId?: string;
  /** Business-error parameters (counts, existing record name/id); additive, absent for 5xx. */
  params?: Record<string, unknown>;
  errors?: FieldError[];
}

function stringifyArgs(args: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args ?? {})) out[k] = Array.isArray(v) ? v.join(', ') : v;
  return out;
}

export function buildProblem(
  n: NormalizedError,
  lang: Lang,
  i18n: Translator,
  requestId: string | undefined,
): ProblemBody {
  const args = stringifyArgs(n.params);
  const title = i18n.translate(`errors.${n.code}`, { lang, args });
  const detailKey = `errors.detail.${n.code}`;
  const detailText = i18n.translate(detailKey, { lang, args });
  const detail = n.detail ?? (detailText === detailKey ? title : detailText);

  const body: ProblemBody = {
    type: problemType(n.code),
    title,
    status: n.status,
    code: n.code,
    detail,
    requestId,
  };
  if (n.params && Object.keys(n.params).length && n.status < 500) body.params = n.params;
  if (n.errors?.length) {
    body.errors = n.errors.map((e) => {
      const fieldArgs = { field: e.field, ...stringifyArgs(e.params) };
      const key = `errors.fields.${e.code}`;
      const msg = i18n.translate(key, { lang, args: fieldArgs });
      return {
        field: e.field,
        code: e.code,
        message:
          msg === key
            ? i18n.translate('errors.fields.INVALID_FORMAT', { lang, args: fieldArgs })
            : msg,
        ...(e.params ? { params: e.params } : {}),
      };
    });
  }
  return body;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly i18n: Translator,
    private readonly getRequestId: () => string | undefined,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      this.logger.error(exception);
      return;
    }
    const http = host.switchToHttp();
    const req = http.getRequest<{ headers: Record<string, string | undefined> }>();
    const res = http.getResponse<{
      status(code: number): { type(t: string): { send(b: unknown): void } };
      setHeader(k: string, v: string): void;
      headersSent?: boolean;
    }>();

    const normalized = normalizeException(exception);
    const requestId = this.getRequestId();
    if (normalized.cause) {
      this.logger.error({ requestId, err: normalized.cause }, 'Unhandled exception');
    }
    if (normalized.status >= 500) {
      captureServerError(normalized.cause ?? exception, requestId ? { requestId } : undefined);
    }
    if (res.headersSent) return;

    const lang = pickLang(req.headers['accept-language']);
    // 5xx never leak internals: only the generic localised text is returned.
    const problem = buildProblem(
      normalized.status >= 500 ? { status: normalized.status, code: normalized.code } : normalized,
      lang,
      this.i18n,
      requestId,
    );
    for (const [k, v] of Object.entries(normalized.headers ?? {})) res.setHeader(k, v);
    res.status(normalized.status).type('application/problem+json').send(problem);
  }
}

export { ERROR_CODES };
