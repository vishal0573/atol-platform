import { Injectable } from '@nestjs/common';
import axios, { AxiosError, AxiosInstance } from 'axios';
import axiosRetry from 'axios-retry';
import { ProviderError } from '../../messaging/messaging.types';
import { WhatsAppConfig } from './whatsapp.config';

export interface TemplateSend {
  to: string;
  name: string;
  languageCode: string;
  components: unknown[];
}

interface GraphError {
  error?: {
    message?: string;
    code?: number;
    error_subcode?: number;
    error_data?: { details?: string };
  };
}

/** Meta error codes that will never succeed on retry (template problems, bad number, window, auth). */
const PERMANENT_CODES = new Set([
  100, 190, 131000, 131005, 131008, 131009, 131026, 131030, 131031, 131047, 131051, 131052, 131053,
  132000, 132001, 132005, 132007, 132012, 132015, 132016, 133010,
]);
const RATE_LIMIT_CODES = new Set([4, 17, 80007, 130429, 131048, 131056]);

/** Typed client over the Graph API (Meta's Node SDK is archived; only the Graph calls are in-house). */
@Injectable()
export class WhatsAppCloudClient {
  private http?: AxiosInstance;
  private httpKey = '';

  constructor(private readonly cfg: WhatsAppConfig) {}

  /** Built lazily so a changed base URL (tests, env) is honoured. */
  private instance(): AxiosInstance {
    const key = `${this.cfg.baseUrl}|${this.cfg.accessToken ?? ''}`;
    if (this.http && key === this.httpKey) return this.http;
    const http = axios.create({
      baseURL: this.cfg.baseUrl,
      timeout: this.cfg.timeoutMs,
      headers: { Authorization: `Bearer ${this.cfg.accessToken ?? ''}` },
    });
    // POSTs are not idempotent: only retry when Meta says "slow down" or is briefly down (request not processed).
    axiosRetry(http, {
      retries: 2,
      retryDelay: axiosRetry.exponentialDelay,
      retryCondition: (e) => [429, 503].includes(e.response?.status ?? 0),
    });
    this.http = http;
    this.httpKey = key;
    return http;
  }

  private toProviderError(e: unknown): ProviderError {
    const ax = e as AxiosError<GraphError>;
    if (!ax.isAxiosError)
      return new ProviderError('SEND_ERROR', String((e as Error)?.message ?? e), true);
    const status = ax.response?.status;
    const fb = ax.response?.data?.error;
    const code = fb?.code;
    const msg = (fb?.error_data?.details ?? fb?.message ?? ax.message).slice(0, 300);
    if (!status) return new ProviderError('NETWORK', msg, true);
    const permanent = code !== undefined && PERMANENT_CODES.has(code);
    const retryable =
      !permanent &&
      (status === 429 || status >= 500 || (code !== undefined && RATE_LIMIT_CODES.has(code)));
    return new ProviderError(code ? `WA_${code}` : `HTTP_${status}`, msg, retryable);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    try {
      return (await this.instance().post<T>(path, body)).data;
    } catch (e) {
      throw this.toProviderError(e);
    }
  }

  private requirePhone(): string {
    const id = this.cfg.phoneNumberId;
    if (!id || !this.cfg.accessToken)
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'WhatsApp credentials are not configured',
        false,
      );
    return id;
  }

  async sendTemplate(m: TemplateSend): Promise<{ providerMsgId: string }> {
    const phone = this.requirePhone();
    const res = await this.post<{ messages?: { id: string }[] }>(`/${phone}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: m.to,
      type: 'template',
      template: {
        name: m.name,
        language: { code: m.languageCode },
        ...(m.components.length ? { components: m.components } : {}),
      },
    });
    const id = res.messages?.[0]?.id;
    if (!id) throw new ProviderError('BAD_RESPONSE', 'WhatsApp did not return a message id', true);
    return { providerMsgId: id };
  }

  async sendText(to: string, text: string): Promise<{ providerMsgId: string }> {
    const phone = this.requirePhone();
    const res = await this.post<{ messages?: { id: string }[] }>(`/${phone}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    });
    const id = res.messages?.[0]?.id;
    if (!id) throw new ProviderError('BAD_RESPONSE', 'WhatsApp did not return a message id', true);
    return { providerMsgId: id };
  }

  /** `POST /{waba}/message_templates`: submits a template for review. */
  async submitTemplate(
    body: Record<string, unknown>,
  ): Promise<{ id: string; status: string; category?: string }> {
    const waba = this.cfg.wabaId;
    if (!waba || !this.cfg.accessToken)
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'WhatsApp credentials are not configured',
        false,
      );
    return this.post(`/${waba}/message_templates`, body);
  }

  /** Quality rating and messaging tier of the business number. */
  async getPhoneNumber(): Promise<{
    display_phone_number?: string;
    quality_rating?: string;
    messaging_limit_tier?: string;
  }> {
    const phone = this.requirePhone();
    try {
      return (
        await this.instance().get(`/${phone}`, {
          params: { fields: 'display_phone_number,quality_rating,messaging_limit_tier' },
        })
      ).data;
    } catch (e) {
      throw this.toProviderError(e);
    }
  }
}
