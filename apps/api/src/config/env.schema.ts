import { z } from 'zod';

/** Empty strings in .env mean "unset". */
const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optStr = z.preprocess(emptyToUndefined, z.string().optional());

/** True for the committed development keys in .env.example (plain or base64 text containing "dev-only" / "change-me"). */
export function isPlaceholderKey(v: string): boolean {
  const texts = [v, Buffer.from(v, 'base64').toString('utf8')].map((s) => s.toLowerCase());
  return texts.some(
    (s) => s.includes('dev-only') || s.includes('change-me') || s.includes('changeme'),
  );
}
const bool = z.preprocess(
  (v) => (typeof v === 'string' ? ['true', '1', 'yes'].includes(v.toLowerCase()) : v),
  z.boolean(),
);
const int = (def: number) => z.preprocess(emptyToUndefined, z.coerce.number().int().default(def));
const duration = (def: string) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d+\s?(s|m|h|d)$/, 'use e.g. 15m, 30d')
      .default(def),
  );

/**
 * Typed env schema. Keep in sync with apps/api/.env.example
 * (docs/architecture/07-environments-deployment.md section 2). Fails fast at boot.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
    TZ: z.string().default('Asia/Kolkata'),
    PORT: int(3000),
    APP_BASE_URL: z.string().url().default('http://localhost:5173'),
    API_BASE_URL: z.string().url().default('http://localhost:3000'),
    CORS_ORIGINS: z.string().default('http://localhost:5173,app://atol'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    TRUST_PROXY: int(0),
    PROCESS_ROLE: z.enum(['api', 'worker']).default('api'),
    /** Phases enabled for this deployment, comma list of 1, 2, 3 (D-96). Switches of other phases cannot be turned on. */
    LICENSED_PHASES: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^\s*[123]\s*(,\s*[123]\s*)*$/, 'use a comma list of 1, 2, 3, e.g. 1 or 1,2,3')
        .default('1'),
    ),

    DATABASE_URL: z.string().min(1),
    DATABASE_URL_RO: optStr,
    SHADOW_DATABASE_URL: optStr,
    REDIS_URL: z.string().min(1),
    REDIS_CACHE_URL: optStr,
    BULL_PREFIX: z.string().default('atol'),
    /** Comma list of IPs allowed to open Bull Board (/api/v1/admin/queues); empty = any IP (admin permission still required). */
    ADMIN_QUEUES_IP_ALLOWLIST: z.string().default(''),

    JWT_ACCESS_TTL: duration('15m'),
    JWT_REFRESH_TTL_STAFF: duration('30d'),
    JWT_REFRESH_TTL_VENDOR: duration('90d'),
    JWT_PRIVATE_KEY_PATH: optStr,
    JWT_PUBLIC_KEY_PATH: optStr,
    JWT_KEY_ID: z.string().default('local'),
    JWT_SECRET: optStr,
    SECRETS_ENC_KEY: optStr,
    SECRETS_ENC_KEY_ID: z.string().default('k1'),
    // key rotation: the key that encrypted older secrets, kept for decrypt only until they are re-encrypted
    SECRETS_ENC_KEY_PREVIOUS: optStr,
    SECRETS_ENC_KEY_PREVIOUS_ID: optStr,
    TOKEN_HMAC_KEY: z.string().min(16, 'TOKEN_HMAC_KEY must be at least 16 chars'),
    OTP_DEV_BYPASS: optStr,
    LOGIN_MAX_FAILURES: int(5),
    LOGIN_LOCK_MINUTES: int(15),
    REFRESH_REUSE_GRACE_SEC: int(0),
    OTP_TTL_SEC: int(300),
    OTP_MAX_ATTEMPTS: int(5),
    OTP_RESENDS_PER_HOUR: int(3),
    OTP_RESEND_AFTER_SEC: int(30),

    // Messaging (ATOL-321). Provider flags are off by default: the dev LogProvider records to `messages` instead.
    WORKERS_ENABLED: z.preprocess(emptyToUndefined, bool.optional()),
    PUSH_ENABLED: bool.default(false),
    /** Firebase service-account JSON file; read lazily by the FCM provider, only when PUSH_ENABLED=true. Never committed. */
    FIREBASE_SERVICE_ACCOUNT_PATH: optStr,
    WHATSAPP_ENABLED: bool.default(false),
    SMS_ENABLED: bool.default(false),
    // WhatsApp Cloud API (ATOL-421..425). Everything WhatsApp (send, webhooks, Flows) is off unless WHATSAPP_ENABLED.
    WHATSAPP_API_BASE_URL: z.string().url().default('https://graph.facebook.com'),
    WHATSAPP_GRAPH_VERSION: z.string().default('v20.0'),
    WHATSAPP_WABA_ID: optStr,
    WHATSAPP_PHONE_NUMBER_ID: optStr,
    WHATSAPP_ACCESS_TOKEN: optStr,
    WHATSAPP_APP_SECRET: optStr,
    WHATSAPP_VERIFY_TOKEN: optStr,
    WHATSAPP_FLOW_PRIVATE_KEY_PATH: optStr,
    /** PEM text alternative to the key file (e.g. from a secret store); the file path wins when both are set. */
    WHATSAPP_FLOW_PRIVATE_KEY: optStr,
    WHATSAPP_FLOW_PRIVATE_KEY_PASSPHRASE: optStr,
    WHATSAPP_HTTP_TIMEOUT_MS: int(10_000),
    WEBHOOK_MAX_ATTEMPTS: int(6),
    WEBHOOK_BACKOFF_MS: int(2_000),
    MESSAGING_CONCURRENCY: int(10),
    MESSAGING_RATE_PER_SEC: int(70),
    MESSAGING_MAX_ATTEMPTS: int(5),
    MESSAGING_BACKOFF_MS: int(10_000),
    /** Recipients of one requirement fan-out that go ahead of the long tail in the send queue (D-LT-9). */
    MESSAGING_FIRST_WAVE: int(20),
    /** Start-up: attempts to reach PostgreSQL before the process gives up and exits (PM2 then restarts it, D-LT-10). */
    DB_CONNECT_MAX_ATTEMPTS: int(12),
    DB_CONNECT_MAX_DELAY_MS: int(15_000),

    // AI (ATOL-510): off until ATOL records consent (Q-26); keys never in git.
    AI_ENABLED: bool.default(false),
    AI_HTTP_TIMEOUT_MS: int(20_000),
    GEMINI_API_KEY: optStr,
    OPENAI_API_KEY: optStr,
    OPENAI_BASE_URL: optStr,
    XAI_API_KEY: optStr,
    XAI_BASE_URL: z.string().default('https://api.x.ai/v1'),
    // Email (ATOL-501): Zoho Mail (zoho.in) with IMAP/SMTP fallback; nothing connects until configured (Q-25).
    ZOHO_ENABLED: bool.default(false),
    ZOHO_DC: z.string().default('in'),
    ZOHO_CLIENT_ID: optStr,
    ZOHO_CLIENT_SECRET: optStr,
    ZOHO_REDIRECT_URI: optStr,
    ZOHO_API_BASE_URL: optStr,
    ZOHO_ACCOUNTS_BASE_URL: optStr,
    EMAIL_POLL_INTERVAL_SEC: int(90),
    EMAIL_FALLBACK_IMAP: bool.default(false),
    EMAIL_ALLOWED_DOMAINS: z.string().default('atol.local'),
    SYSTEM_SMTP_URL: optStr,
    SYSTEM_MAIL_FROM: z.string().default('ATOL <noreply@atol.local>'),

    // SMS fallback (ATOL-622): MSG91 Flow API with DLT-registered templates. Off unless SMS_ENABLED and the credentials are set.
    MSG91_BASE_URL: z.string().url().default('https://control.msg91.com'),
    MSG91_AUTH_KEY: optStr,
    /** DLT header (sender id), e.g. ATOLTR. */
    MSG91_SENDER_ID: optStr,
    /** DLT-approved OTP template id (code in ##VAR1##). Needed for partner OTP login over SMS. */
    MSG91_TEMPLATE_OTP_ID: optStr,
    MSG91_DLT_ENTITY_ID: optStr,
    /** Shared secret of the delivery-report webhook (/webhooks/msg91); the webhook is refused while empty. */
    MSG91_WEBHOOK_SECRET: optStr,
    MSG91_HTTP_TIMEOUT_MS: int(10_000),
    // Google Maps (ATOL-629): server key restricted by IP and API. Off unless GOOGLE_MAPS_ENABLED and the key are set.
    GOOGLE_MAPS_ENABLED: bool.default(false),
    GOOGLE_MAPS_API_KEY: optStr,
    GOOGLE_MAPS_HTTP_TIMEOUT_MS: int(8_000),

    // Legacy software integration (Phase 3, ADR-009). Nothing is served or called while LEGACY_MODE is off.
    LEGACY_MODE: z.preprocess(emptyToUndefined, z.enum(['off', 'api', 'file']).default('off')),
    /** sha256 hex of the key issued to the legacy provider (X-Api-Key); the key itself is never stored. */
    LEGACY_API_KEY_HASH: optStr,
    /** Comma list of IPs (or CIDR-free exact IPs) allowed to call /integration/legacy; empty = any IP (key still required). */
    LEGACY_ALLOWED_IPS: optStr,
    /** Base URL of the legacy system, only used by mode api when the platform calls it. */
    LEGACY_BASE_URL: optStr,
    /** Bearer key the platform presents when it calls the legacy system. */
    LEGACY_OUTBOUND_KEY: optStr,
    /** Folder of the CSV exchange (outbound, inbound, processed, rejected) used by mode file. */
    LEGACY_EXCHANGE_DIR: z.string().default('./data/exchange'),
    LEGACY_HTTP_TIMEOUT_MS: int(10_000),
    LEGACY_RATE_LIMIT_PER_MIN: int(60),

    THROTTLE_DEFAULT_PER_MIN: int(300),
    THROTTLE_LOGIN_PER_MIN: int(10),
    THROTTLE_OTP_PER_10MIN: int(3),

    SENTRY_DSN: optStr,
    SENTRY_TRACES_SAMPLE_RATE: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(0).max(1).default(0.05),
    ),
    METRICS_ENABLED: bool.default(true),
    /** Bearer token Prometheus presents to /metrics; with none set the endpoint refuses everyone. */
    METRICS_TOKEN: optStr,
    GIT_SHA: z.string().default('dev'),
    /** ISO timestamp of the build, injected by infra/scripts/deploy.sh. */
    BUILD_TIME: optStr,
    STORAGE_LOCAL_ROOT: z.string().default('./uploads'),
  })
  .superRefine((env, ctx) => {
    const hasHs = !!env.JWT_SECRET && env.JWT_SECRET.length >= 32;
    const hasRs = !!env.JWT_PRIVATE_KEY_PATH && !!env.JWT_PUBLIC_KEY_PATH;
    if (!hasHs && !hasRs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message:
          'Set JWT_SECRET (>= 32 chars) or both JWT_PRIVATE_KEY_PATH and JWT_PUBLIC_KEY_PATH',
      });
    }
    if (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging') {
      if (env.OTP_DEV_BYPASS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['OTP_DEV_BYPASS'],
          message: 'must be empty in production and staging',
        });
      }
      if (env.TRUST_PROXY < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TRUST_PROXY'],
          message:
            'must be >= 1 behind the reverse proxy (otherwise every client shares the proxy IP for throttling and audit)',
        });
      }
    }
    if (env.NODE_ENV === 'production') {
      if (!hasRs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_PRIVATE_KEY_PATH'],
          message: 'production requires RS256 key files',
        });
      }
      // key material strength (ATOL-639 hardening): `openssl rand -base64 32` is 44 chars; anything shorter is a weak secret
      if (!env.SECRETS_ENC_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SECRETS_ENC_KEY'],
          message:
            'production requires SECRETS_ENC_KEY (mailbox and integration secrets are encrypted with it)',
        });
      }
      if (env.SECRETS_ENC_KEY_PREVIOUS && !env.SECRETS_ENC_KEY_PREVIOUS_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SECRETS_ENC_KEY_PREVIOUS_ID'],
          message: 'set the key id that SECRETS_ENC_KEY_PREVIOUS was used with',
        });
      }
      for (const name of [
        'TOKEN_HMAC_KEY',
        'SECRETS_ENC_KEY',
        'SECRETS_ENC_KEY_PREVIOUS',
      ] as const) {
        const v = env[name];
        if (v && v.length < 32) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [name],
            message: 'must be at least 32 characters in production (openssl rand -base64 32)',
          });
        }
        if (v && isPlaceholderKey(v)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [name],
            message:
              'is the development placeholder from .env.example; generate a real key (openssl rand -base64 32)',
          });
        }
      }
      if (env.METRICS_ENABLED && env.METRICS_TOKEN) {
        if (isPlaceholderKey(env.METRICS_TOKEN)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['METRICS_TOKEN'],
            message:
              'is the development placeholder from .env.example; generate a real token (openssl rand -hex 32)',
          });
        } else if (env.METRICS_TOKEN.length < 32) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['METRICS_TOKEN'],
            message: 'must be at least 32 characters in production (openssl rand -hex 32)',
          });
        }
      }
      if (env.CORS_ORIGINS.split(',').some((o) => o.trim() === '*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGINS'],
          message: 'a wildcard origin is not allowed in production (credentials are enabled)',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return parsed.data;
}
