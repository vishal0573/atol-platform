import { Injectable } from '@nestjs/common';
import axios, { AxiosError } from 'axios';
import { LegacyConfig } from './legacy.config';

export interface PullResult {
  items: Record<string, unknown>[];
  nextCursor: string | null;
}

/** Why a call failed, kept short for the log (no URLs with keys, no bodies). */
export class GatewayError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

/**
 * Outbound REST calls to the legacy system (mode `api`, ADR-009 section 3). One attempt per call: retries are the job's
 * (3 retries with back-off, then an alert), so there is no second retry layer here. Disabled unless LEGACY_MODE=api and the
 * base URL and outbound key are set.
 */
@Injectable()
export class LegacyGateway {
  constructor(private readonly cfg: LegacyConfig) {}

  private client() {
    if (!this.cfg.apiReady) throw new GatewayError('LEGACY_API_NOT_CONFIGURED', false);
    return axios.create({
      baseURL: `${this.cfg.baseUrl}/atol/sync`,
      timeout: this.cfg.httpTimeoutMs,
      headers: { Authorization: `Bearer ${this.cfg.outboundKey}` },
      maxRedirects: 0,
      validateStatus: (s) => s >= 200 && s < 300,
    });
  }

  private fail(e: unknown): never {
    if (e instanceof GatewayError) throw e;
    const ax = e as AxiosError;
    const status = ax.response?.status;
    // 4xx other than 408/429 means our request is wrong: retrying the same call cannot help
    const retryable = !status || status >= 500 || status === 408 || status === 429;
    throw new GatewayError(
      status ? `LEGACY_HTTP_${status}` : `LEGACY_NETWORK_${ax.code ?? 'ERROR'}`,
      retryable,
    );
  }

  async pull(entity: string, cursor: string | null): Promise<PullResult> {
    try {
      const res = await this.client().get(`/${entity}`, { params: cursor ? { cursor } : {} });
      const body = res.data as { items?: unknown; nextCursor?: unknown };
      if (!Array.isArray(body?.items)) throw new GatewayError('LEGACY_BAD_RESPONSE', false);
      return {
        items: body.items as Record<string, unknown>[],
        nextCursor: typeof body.nextCursor === 'string' ? body.nextCursor : null,
      };
    } catch (e) {
      return this.fail(e);
    }
  }

  async push(entity: string, items: Record<string, unknown>[], runKey: string): Promise<number> {
    try {
      const res = await this.client().post(
        `/${entity}`,
        { items },
        { headers: { 'Idempotency-Key': runKey } },
      );
      const accepted = (res.data as { accepted?: unknown })?.accepted;
      return typeof accepted === 'number' ? accepted : items.length;
    } catch (e) {
      return this.fail(e);
    }
  }
}
