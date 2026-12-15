import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert } from 'firebase-admin/app';
import { createTransport } from 'nodemailer';
import type { Env } from '../../config/env.schema';
import { Msg91Client, type FetchLike } from '../messaging/providers/msg91.client';

/** Outcome shown under the Test button. `detail` never contains a secret. */
export interface TestResult {
  ok: boolean;
  /** i18n key suffix for the web (integrations.test.<code>). */
  code: string;
  detail?: string;
}

/** Optional HTTP override (tests); production uses global fetch. */
export const TESTER_FETCH = Symbol('TESTER_FETCH');

const ok = (code: string, detail?: string): TestResult => ({ ok: true, code, detail });
const fail = (code: string, detail?: string): TestResult => ({ ok: false, code, detail });

/** Strips anything that looks like a key or token from a provider message before it reaches the screen. */
export function safeDetail(text: string, secrets: (string | undefined)[]): string {
  let out = text.slice(0, 200);
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join('••••');
  return out.replace(/(key|token|secret|authkey)=[^&\s]+/gi, '$1=••••');
}

/**
 * "Test connection" for each integration (D-114), using the values in use (saved admin value, else server value).
 * Read-only calls where the provider has one (WhatsApp phone number, model lists, Maps distance); SMS and system email
 * send one real message to the number or address the admin typed. Each call has a short timeout.
 */
@Injectable()
export class IntegrationTester {
  private readonly http: FetchLike;

  constructor(
    private readonly config: ConfigService<Env, true>,
    @Optional() @Inject(TESTER_FETCH) http?: FetchLike,
  ) {
    this.http = http ?? ((u, i) => fetch(u, i));
  }

  private get<K extends keyof Env>(k: K): Env[K] {
    return this.config.get(k, { infer: true }) as Env[K];
  }

  async run(key: string, target?: { mobile?: string; email?: string }): Promise<TestResult> {
    try {
      switch (key) {
        case 'whatsapp':
          return await this.whatsapp();
        case 'sms':
          return await this.sms(target?.mobile);
        case 'zoho':
          return await this.zoho();
        case 'systemSmtp':
          return await this.smtp(target?.email);
        case 'maps':
          return await this.maps();
        case 'push':
          return await this.push();
        case 'ai':
          return await this.ai();
        case 'sentry':
          return this.sentry();
        case 'legacy':
          return await this.legacy();
        case 'storage':
          return await this.storage();
        default:
          return fail('unknown');
      }
    } catch (e) {
      return fail('error', safeDetail((e as Error).message, this.allSecrets()));
    }
  }

  private allSecrets(): (string | undefined)[] {
    return [
      this.get('WHATSAPP_ACCESS_TOKEN'),
      this.get('MSG91_AUTH_KEY'),
      this.get('ZOHO_CLIENT_SECRET'),
      this.get('SYSTEM_SMTP_URL'),
      this.get('GOOGLE_MAPS_API_KEY'),
      this.get('GEMINI_API_KEY'),
      this.get('OPENAI_API_KEY'),
      this.get('XAI_API_KEY'),
      this.get('LEGACY_OUTBOUND_KEY'),
    ];
  }

  private timeout(ms = 10_000) {
    return AbortSignal.timeout(ms);
  }

  private async whatsapp(): Promise<TestResult> {
    const id = this.get('WHATSAPP_PHONE_NUMBER_ID');
    const token = this.get('WHATSAPP_ACCESS_TOKEN');
    if (!id || !token) return fail('missing');
    const base = `${this.get('WHATSAPP_API_BASE_URL').replace(/\/+$/, '')}/${this.get('WHATSAPP_GRAPH_VERSION')}`;
    const res = await this.http(
      `${base}/${encodeURIComponent(id)}?fields=display_phone_number,verified_name`,
      { headers: { authorization: `Bearer ${token}` }, signal: this.timeout() },
    );
    const body = (await res.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string };
    };
    if (!res.ok) return fail('refused', safeDetail(body.error?.message ?? res.statusText, [token]));
    return ok(
      'connected',
      [body.verified_name, body.display_phone_number].filter(Boolean).join(' · '),
    );
  }

  private async sms(mobile?: string): Promise<TestResult> {
    const templateId = this.get('MSG91_TEMPLATE_OTP_ID');
    const client = new Msg91Client(
      {
        baseUrl: this.get('MSG91_BASE_URL'),
        authKey: this.get('MSG91_AUTH_KEY'),
        senderId: this.get('MSG91_SENDER_ID'),
        timeoutMs: this.get('MSG91_HTTP_TIMEOUT_MS'),
      },
      this.http,
    );
    if (!client.configured || !templateId) return fail('missing');
    const digits = (mobile ?? '').replace(/\D/g, '');
    if (!/^(91)?[6-9]\d{9}$/.test(digits)) return fail('need_mobile');
    const to = digits.length === 10 ? `91${digits}` : digits;
    await client.sendFlow({ templateId, mobile: to, vars: { v1: '123456' } });
    return ok('sent', `+${to.slice(0, 2)} ••••• ${to.slice(-4)}`);
  }

  private async zoho(): Promise<TestResult> {
    if (
      !this.get('ZOHO_CLIENT_ID') ||
      !this.get('ZOHO_CLIENT_SECRET') ||
      !this.get('ZOHO_REDIRECT_URI')
    )
      return fail('missing');
    const accounts =
      this.get('ZOHO_ACCOUNTS_BASE_URL') ?? `https://accounts.zoho.${this.get('ZOHO_DC')}`;
    const res = await this.http(`${accounts.replace(/\/+$/, '')}/oauth/serverinfo`, {
      signal: this.timeout(),
    });
    if (!res.ok) return fail('unreachable', String(res.status));
    // client id and secret are checked by Zoho only when a mailbox is connected (OAuth consent)
    return ok('reachable_connect_mailbox');
  }

  private async smtp(email?: string): Promise<TestResult> {
    const url = this.get('SYSTEM_SMTP_URL');
    if (!url) return fail('missing');
    const transport = createTransport(url);
    try {
      await transport.verify();
      if (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('need_email');
        await transport.sendMail({
          from: this.get('SYSTEM_MAIL_FROM'),
          to: email,
          subject: 'ATOL test email',
          text: 'This is a test email from ATOL Administration > Integrations.',
        });
        return ok('sent', email);
      }
      return ok('connected');
    } finally {
      transport.close();
    }
  }

  private async maps(): Promise<TestResult> {
    const key = this.get('GOOGLE_MAPS_API_KEY');
    if (!key) return fail('missing');
    const url =
      'https://maps.googleapis.com/maps/api/distancematrix/json?origins=560001,India&destinations=560002,India&key=' +
      encodeURIComponent(key);
    const res = await this.http(url, {
      signal: this.timeout(this.get('GOOGLE_MAPS_HTTP_TIMEOUT_MS')),
    });
    const body = (await res.json().catch(() => ({}))) as {
      status?: string;
      error_message?: string;
    };
    if (body.status !== 'OK')
      return fail(
        'refused',
        safeDetail(`${body.status ?? res.status} ${body.error_message ?? ''}`, [key]),
      );
    return ok('connected');
  }

  private async push(): Promise<TestResult> {
    const inline = this.get('FIREBASE_SERVICE_ACCOUNT_JSON');
    const path = this.get('FIREBASE_SERVICE_ACCOUNT_PATH');
    let json: Record<string, string>;
    try {
      if (inline) json = JSON.parse(inline) as Record<string, string>;
      else if (path) json = JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
      else return fail('missing');
    } catch {
      return fail('invalid_json');
    }
    const token = await cert(json).getAccessToken();
    if (!token.access_token) return fail('refused');
    return ok('connected', json.project_id);
  }

  private async ai(): Promise<TestResult> {
    const results: string[] = [];
    let any = false;
    let allOk = true;
    const probe = async (
      name: string,
      url: string,
      headers: Record<string, string>,
      secret: string,
    ) => {
      any = true;
      const res = await this.http(url, {
        headers,
        signal: this.timeout(this.get('AI_HTTP_TIMEOUT_MS')),
      });
      if (res.ok) results.push(`${name}: OK`);
      else {
        allOk = false;
        results.push(`${name}: ${safeDetail(`${res.status} ${res.statusText}`, [secret])}`);
      }
    };
    const gemini = this.get('GEMINI_API_KEY');
    if (gemini)
      await probe(
        'Gemini',
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(gemini)}`,
        {},
        gemini,
      );
    const openai = this.get('OPENAI_API_KEY');
    if (openai)
      await probe(
        'OpenAI',
        `${(this.get('OPENAI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/+$/, '')}/models`,
        { authorization: `Bearer ${openai}` },
        openai,
      );
    const xai = this.get('XAI_API_KEY');
    if (xai)
      await probe(
        'xAI',
        `${this.get('XAI_BASE_URL').replace(/\/+$/, '')}/models`,
        { authorization: `Bearer ${xai}` },
        xai,
      );
    if (!any) return fail('missing');
    return allOk ? ok('connected', results.join(' · ')) : fail('refused', results.join(' · '));
  }

  private sentry(): TestResult {
    const dsn = this.get('SENTRY_DSN');
    if (!dsn) return fail('missing');
    try {
      const u = new URL(dsn);
      if (!u.username || !/\/\d+$/.test(u.pathname)) return fail('invalid_dsn');
      return ok('dsn_valid_restart', u.host);
    } catch {
      return fail('invalid_dsn');
    }
  }

  private async legacy(): Promise<TestResult> {
    const mode = this.get('LEGACY_MODE');
    if (mode === 'off') return ok('off');
    if (mode === 'file') return ok('file_mode');
    const base = this.get('LEGACY_BASE_URL');
    if (!base) return ok('api_inbound_only');
    const res = await this.http(base, {
      method: 'GET',
      signal: this.timeout(this.get('LEGACY_HTTP_TIMEOUT_MS')),
    });
    return ok('reachable', String(res.status));
  }

  private async storage(): Promise<TestResult> {
    const root = this.get('STORAGE_LOCAL_ROOT');
    await mkdir(root, { recursive: true });
    const file = join(root, `.write-test-${randomUUID()}`);
    await writeFile(file, 'ok');
    await unlink(file);
    return ok('writable');
  }
}
