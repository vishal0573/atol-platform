import { ProviderError } from '../messaging.types';

export interface Msg91Config {
  baseUrl: string;
  authKey?: string;
  senderId?: string;
  timeoutMs: number;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * MSG91 Flow API client (docs/architecture/05 section 3). One request per SMS: `template_id` is the DLT-approved
 * template registered in MSG91 and `VARn` fill its `##VARn##` placeholders. Network and 5xx errors are retryable,
 * 4xx are permanent. The HTTP function is injectable so tests never call the network.
 */
export class Msg91Client {
  constructor(
    private readonly cfg: Msg91Config,
    private readonly http: FetchLike = (u, i) => fetch(u, i),
  ) {}

  get configured(): boolean {
    return !!this.cfg.authKey && !!this.cfg.senderId;
  }

  async sendFlow(a: {
    templateId: string;
    mobile: string;
    vars: Record<string, string>;
  }): Promise<{ requestId: string }> {
    if (!this.configured)
      throw new ProviderError('PROVIDER_NOT_CONFIGURED', 'MSG91 credentials are not set', false);
    const recipient: Record<string, string> = { mobiles: a.mobile };
    for (const [k, v] of Object.entries(a.vars)) recipient[k.replace(/^v/, 'VAR')] = v;
    let res: Response;
    try {
      res = await this.http(`${this.cfg.baseUrl.replace(/\/$/, '')}/api/v5/flow/`, {
        method: 'POST',
        headers: {
          authkey: this.cfg.authKey as string,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          template_id: a.templateId,
          sender: this.cfg.senderId,
          short_url: '0',
          recipients: [recipient],
        }),
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
    } catch (e) {
      throw new ProviderError('SMS_NETWORK', `MSG91 request failed: ${(e as Error).message}`, true);
    }
    const body = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (!res.ok || body.type === 'error') {
      const retryable = res.status >= 500 || res.status === 429;
      throw new ProviderError(
        `SMS_HTTP_${res.status}`,
        `MSG91 refused: ${String(body.message ?? res.statusText).slice(0, 200)}`,
        retryable,
      );
    }
    return { requestId: String(body.message ?? '') };
  }
}
