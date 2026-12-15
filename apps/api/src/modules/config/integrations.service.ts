import { existsSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { envOnly, overlayHas } from '../../config/config-overlay';
import type { Env } from '../../config/env.schema';

/** How the admin screen edits a field. `multiline` is a secret pasted as a block (PEM key, service-account JSON). */
export type FieldType = 'secret' | 'multiline' | 'text' | 'url' | 'bool' | 'number' | 'select';

export interface IntegrationField {
  name: string;
  type: FieldType;
  /** Secrets show only the last 4 characters here; the full value needs the reveal call. */
  secret: boolean;
  required: boolean;
  set: boolean;
  hint: string | null;
  /** Where the value in use comes from: saved in admin, the server env file, or nowhere. */
  source: 'admin' | 'server' | null;
  /** False for file paths on the server: they stay in the server file. */
  editable: boolean;
  options?: string[];
}

export interface IntegrationStatus {
  key: string;
  enabled: boolean;
  /** Every required field is set (and, for Firebase, the key file or pasted JSON exists). */
  configured: boolean;
  /** A change applies only after the next restart (Sentry is set up when the process starts). */
  restartToApply: boolean;
  /** The test button needs a phone number or email address to send to. */
  testNeeds: 'mobile' | 'email' | null;
  fields: IntegrationField[];
}

export interface FieldDef {
  name: keyof Env;
  type: FieldType;
  required?: boolean;
  /** A path on the server: shown, never editable from the screen. */
  file?: boolean;
  options?: string[];
}
export interface IntegrationDef {
  key: string;
  enabled: (v: (k: keyof Env) => unknown) => boolean;
  fields: FieldDef[];
  restartToApply?: boolean;
  testNeeds?: 'mobile' | 'email';
}

const f = (name: keyof Env, type: FieldType, required = false, extra: Partial<FieldDef> = {}) => ({
  name,
  type,
  required,
  ...extra,
});
const isSecretType = (t: FieldType) => t === 'secret' || t === 'multiline';

/**
 * Every setting the admin screen may show or save (D-114). Keys outside this list (database, JWT, encryption, Redis)
 * can never be saved from the screen: `IntegrationSettingsService` rejects them.
 */
export const INTEGRATION_DEFS: IntegrationDef[] = [
  {
    key: 'whatsapp',
    enabled: (v) => v('WHATSAPP_ENABLED') === true,
    fields: [
      f('WHATSAPP_ENABLED', 'bool'),
      f('WHATSAPP_WABA_ID', 'text', true),
      f('WHATSAPP_PHONE_NUMBER_ID', 'text', true),
      f('WHATSAPP_ACCESS_TOKEN', 'secret', true),
      f('WHATSAPP_APP_SECRET', 'secret', true),
      f('WHATSAPP_VERIFY_TOKEN', 'secret', true),
      f('WHATSAPP_API_BASE_URL', 'url'),
      f('WHATSAPP_GRAPH_VERSION', 'text'),
      f('WHATSAPP_FLOW_PRIVATE_KEY', 'multiline'),
      f('WHATSAPP_FLOW_PRIVATE_KEY_PASSPHRASE', 'secret'),
      f('WHATSAPP_FLOW_PRIVATE_KEY_PATH', 'text', false, { file: true }),
      f('WHATSAPP_HTTP_TIMEOUT_MS', 'number'),
    ],
  },
  {
    key: 'sms',
    enabled: (v) => v('SMS_ENABLED') === true,
    testNeeds: 'mobile',
    fields: [
      f('SMS_ENABLED', 'bool'),
      f('MSG91_AUTH_KEY', 'secret', true),
      f('MSG91_SENDER_ID', 'text', true),
      f('MSG91_TEMPLATE_OTP_ID', 'text', true),
      f('MSG91_DLT_ENTITY_ID', 'text'),
      f('MSG91_WEBHOOK_SECRET', 'secret'),
      f('MSG91_BASE_URL', 'url'),
      f('MSG91_HTTP_TIMEOUT_MS', 'number'),
    ],
  },
  {
    key: 'zoho',
    enabled: (v) => v('ZOHO_ENABLED') === true,
    fields: [
      f('ZOHO_ENABLED', 'bool'),
      f('ZOHO_DC', 'select', false, { options: ['in', 'com', 'eu', 'com.au', 'jp'] }),
      f('ZOHO_CLIENT_ID', 'text', true),
      f('ZOHO_CLIENT_SECRET', 'secret', true),
      f('ZOHO_REDIRECT_URI', 'url', true),
      f('ZOHO_API_BASE_URL', 'url'),
      f('ZOHO_ACCOUNTS_BASE_URL', 'url'),
      f('EMAIL_FALLBACK_IMAP', 'bool'),
    ],
  },
  {
    key: 'systemSmtp',
    enabled: (v) => !!v('SYSTEM_SMTP_URL'),
    testNeeds: 'email',
    fields: [f('SYSTEM_SMTP_URL', 'secret', true), f('SYSTEM_MAIL_FROM', 'text')],
  },
  {
    key: 'maps',
    enabled: (v) => v('GOOGLE_MAPS_ENABLED') === true,
    fields: [
      f('GOOGLE_MAPS_ENABLED', 'bool'),
      f('GOOGLE_MAPS_API_KEY', 'secret', true),
      f('GOOGLE_MAPS_HTTP_TIMEOUT_MS', 'number'),
    ],
  },
  {
    key: 'push',
    enabled: (v) => v('PUSH_ENABLED') === true,
    fields: [
      f('PUSH_ENABLED', 'bool'),
      f('FIREBASE_SERVICE_ACCOUNT_JSON', 'multiline'),
      f('FIREBASE_SERVICE_ACCOUNT_PATH', 'text', false, { file: true }),
    ],
  },
  {
    key: 'ai',
    enabled: (v) => v('AI_ENABLED') === true,
    // at least one provider key is needed; they are optional individually
    fields: [
      f('AI_ENABLED', 'bool'),
      f('GEMINI_API_KEY', 'secret'),
      f('OPENAI_API_KEY', 'secret'),
      f('OPENAI_BASE_URL', 'url'),
      f('XAI_API_KEY', 'secret'),
      f('XAI_BASE_URL', 'url'),
      f('AI_HTTP_TIMEOUT_MS', 'number'),
    ],
  },
  {
    key: 'sentry',
    enabled: (v) => !!v('SENTRY_DSN'),
    restartToApply: true,
    fields: [f('SENTRY_DSN', 'secret', true), f('SENTRY_TRACES_SAMPLE_RATE', 'number')],
  },
  {
    key: 'legacy',
    enabled: (v) => v('LEGACY_MODE') !== 'off',
    fields: [
      f('LEGACY_MODE', 'select', false, { options: ['off', 'api', 'file'] }),
      f('LEGACY_API_KEY_HASH', 'secret'),
      f('LEGACY_ALLOWED_IPS', 'text'),
      f('LEGACY_BASE_URL', 'url'),
      f('LEGACY_OUTBOUND_KEY', 'secret'),
      f('LEGACY_HTTP_TIMEOUT_MS', 'number'),
      f('LEGACY_RATE_LIMIT_PER_MIN', 'number'),
      f('LEGACY_EXCHANGE_DIR', 'text', false, { file: true }),
    ],
  },
  {
    key: 'storage',
    enabled: () => true,
    fields: [f('STORAGE_LOCAL_ROOT', 'text', true, { file: true })],
  },
];

/** Keys that may be saved from the screen: catalogue fields that are not server paths. */
export const EDITABLE_KEYS: ReadonlySet<string> = new Set(
  INTEGRATION_DEFS.flatMap((d) => d.fields.filter((x) => !x.file).map((x) => String(x.name))),
);

export function findField(
  integration: string,
  name: string,
): { def: IntegrationDef; field: FieldDef } | null {
  const def = INTEGRATION_DEFS.find((d) => d.key === integration);
  const field = def?.fields.find((x) => x.name === name);
  return def && field ? { def, field } : null;
}

/** Last four characters only; a value too short to hide behind that shows no characters at all. */
export function maskSecret(value: string): string {
  return value.length >= 12 ? `••••${value.slice(-4)}` : '••••';
}

/**
 * Pure builder (unit-testable): `read` is the effective config lookup (admin value over env), `fromAdmin` says whether a
 * key has a saved admin value, `fileExists` is the disk check for key files.
 */
export function buildIntegrations(
  read: (k: keyof Env) => unknown,
  fileExists: (path: string) => boolean = existsSync,
  fromAdmin: (k: string) => boolean = () => false,
): IntegrationStatus[] {
  return INTEGRATION_DEFS.map((d) => {
    const fields: IntegrationField[] = d.fields.map((x) => {
      const raw = read(x.name);
      const str = raw === undefined || raw === null || raw === '' ? null : String(raw);
      const set = str !== null && (!x.file || fileExists(str));
      const secret = isSecretType(x.type);
      return {
        name: String(x.name),
        type: x.type,
        secret,
        required: !!x.required,
        set,
        hint: str === null ? null : secret ? maskSecret(str) : str,
        source: str === null ? null : fromAdmin(String(x.name)) ? 'admin' : 'server',
        editable: !x.file,
        ...(x.options ? { options: x.options } : {}),
      };
    });
    const isSet = (n: keyof Env) => fields.find((x) => x.name === n)?.set ?? false;
    const required = d.fields.map((x, i) => (x.required ? fields[i]!.set : true));
    let extra = true;
    if (d.key === 'ai')
      extra = isSet('GEMINI_API_KEY') || isSet('OPENAI_API_KEY') || isSet('XAI_API_KEY');
    if (d.key === 'push')
      extra = isSet('FIREBASE_SERVICE_ACCOUNT_JSON') || isSet('FIREBASE_SERVICE_ACCOUNT_PATH');
    return {
      key: d.key,
      enabled: d.enabled(read),
      configured: required.every(Boolean) && extra,
      restartToApply: !!d.restartToApply,
      testNeeds: d.testNeeds ?? null,
      fields,
    };
  });
}

/** Integration status for administrators (D-113, D-114). Secrets are masked here; the full value needs re-auth. */
@Injectable()
export class IntegrationsService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  list(): IntegrationStatus[] {
    return buildIntegrations(
      (k) => this.config.get(k, { infer: true }),
      existsSync,
      (k) => overlayHas(k),
    );
  }

  /** The env value of a key, ignoring any admin value. */
  serverValue(key: keyof Env): unknown {
    return envOnly(this.config, key);
  }
}
