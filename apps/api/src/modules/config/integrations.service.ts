import { existsSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';

export interface IntegrationField {
  name: string;
  /** Secrets show only the last 4 characters; other settings show their value. */
  secret: boolean;
  set: boolean;
  hint: string | null;
}

export interface IntegrationStatus {
  key: string;
  enabled: boolean;
  /** Every required field is set (and, for Firebase, the key file exists). */
  configured: boolean;
  fields: IntegrationField[];
}

type Field = { name: keyof Env; secret?: boolean; required?: boolean; file?: boolean };
interface Def {
  key: string;
  enabled: (v: (k: keyof Env) => unknown) => boolean;
  fields: Field[];
}

const S = (name: keyof Env, required = true): Field => ({ name, secret: true, required });
const P = (name: keyof Env, required = false): Field => ({ name, required });

const DEFS: Def[] = [
  {
    key: 'whatsapp',
    enabled: (v) => v('WHATSAPP_ENABLED') === true,
    fields: [
      P('WHATSAPP_API_BASE_URL'),
      P('WHATSAPP_GRAPH_VERSION'),
      P('WHATSAPP_WABA_ID', true),
      P('WHATSAPP_PHONE_NUMBER_ID', true),
      S('WHATSAPP_ACCESS_TOKEN'),
      S('WHATSAPP_APP_SECRET'),
      S('WHATSAPP_VERIFY_TOKEN'),
    ],
  },
  {
    key: 'sms',
    enabled: (v) => v('SMS_ENABLED') === true,
    fields: [
      P('MSG91_BASE_URL'),
      S('MSG91_AUTH_KEY'),
      P('MSG91_SENDER_ID', true),
      P('MSG91_TEMPLATE_OTP_ID', true),
      P('MSG91_DLT_ENTITY_ID'),
      S('MSG91_WEBHOOK_SECRET', false),
    ],
  },
  {
    key: 'zoho',
    enabled: (v) => v('ZOHO_ENABLED') === true,
    fields: [
      P('ZOHO_DC'),
      P('ZOHO_CLIENT_ID', true),
      S('ZOHO_CLIENT_SECRET'),
      P('ZOHO_REDIRECT_URI', true),
    ],
  },
  {
    key: 'systemSmtp',
    enabled: (v) => !!v('SYSTEM_SMTP_URL'),
    fields: [S('SYSTEM_SMTP_URL'), P('SYSTEM_MAIL_FROM')],
  },
  {
    key: 'maps',
    enabled: (v) => v('GOOGLE_MAPS_ENABLED') === true,
    fields: [S('GOOGLE_MAPS_API_KEY')],
  },
  {
    key: 'push',
    enabled: (v) => v('PUSH_ENABLED') === true,
    fields: [{ name: 'FIREBASE_SERVICE_ACCOUNT_PATH', required: true, file: true }],
  },
  {
    key: 'ai',
    enabled: (v) => v('AI_ENABLED') === true,
    // at least one provider key is needed; they are optional individually
    fields: [S('GEMINI_API_KEY', false), S('OPENAI_API_KEY', false), S('XAI_API_KEY', false)],
  },
  {
    key: 'sentry',
    enabled: (v) => !!v('SENTRY_DSN'),
    fields: [S('SENTRY_DSN')],
  },
  {
    key: 'legacy',
    enabled: (v) => v('LEGACY_MODE') !== 'off',
    fields: [
      P('LEGACY_MODE'),
      S('LEGACY_API_KEY_HASH'),
      P('LEGACY_BASE_URL'),
      S('LEGACY_OUTBOUND_KEY', false),
    ],
  },
  {
    key: 'storage',
    enabled: () => true,
    fields: [P('STORAGE_LOCAL_ROOT', true)],
  },
];

/** Last four characters only; a value too short to hide behind that shows no characters at all. */
export function maskSecret(value: string): string {
  return value.length >= 12 ? `••••${value.slice(-4)}` : '••••';
}

/** Pure builder (unit-testable): `read` is the typed config lookup, `fileExists` the disk check for key files. */
export function buildIntegrations(
  read: (k: keyof Env) => unknown,
  fileExists: (path: string) => boolean = existsSync,
): IntegrationStatus[] {
  return DEFS.map((d) => {
    const fields: IntegrationField[] = d.fields.map((f) => {
      const raw = read(f.name);
      const str = raw === undefined || raw === null || raw === '' ? null : String(raw);
      const set = str !== null && (!f.file || fileExists(str));
      return {
        name: String(f.name),
        secret: !!f.secret,
        set,
        hint: str === null ? null : f.secret ? maskSecret(str) : str,
      };
    });
    const required = d.fields.map((f, i) => (f.required ? fields[i]!.set : true));
    const anyKey = d.key === 'ai' ? fields.some((f) => f.set) : true;
    return {
      key: d.key,
      enabled: d.enabled(read),
      configured: required.every(Boolean) && anyKey,
      fields,
    };
  });
}

/** Read-only integration status for administrators (D-113). Secrets are masked here and never returned in full. */
@Injectable()
export class IntegrationsService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  list(): IntegrationStatus[] {
    return buildIntegrations((k) => this.config.get(k, { infer: true }));
  }
}
