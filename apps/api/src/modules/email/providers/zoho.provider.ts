import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailAccount } from '@prisma/client';
import axios, { AxiosInstance } from 'axios';
import axiosRetry from 'axios-retry';
import { simpleParser, ParsedMail, AddressObject } from 'mailparser';
import { AuthorizationCode } from 'simple-oauth2';
import type { Env } from '../../../config/env.schema';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SecretBox } from '../secret-box';
import {
  ConnectedAccount,
  FetchResult,
  MailAddress,
  MailProvider,
  MailProviderError,
  OutgoingMail,
  RawEmail,
  SentInfo,
} from './mail-provider';

const SCOPES = 'ZohoMail.accounts.READ,ZohoMail.messages.ALL,ZohoMail.folders.READ';
const PAGE = 100;

export const toAddresses = (o: AddressObject | AddressObject[] | undefined): MailAddress[] => {
  const list = Array.isArray(o) ? o : o ? [o] : [];
  return list.flatMap((a) =>
    a.value.flatMap((v) =>
      v.address ? [{ address: v.address.toLowerCase(), name: v.name || undefined }] : [],
    ),
  );
};

/** Provider-neutral message from a parsed RFC 822 source (shared with the IMAP provider). */
export function fromParsed(
  p: ParsedMail,
  providerMsgId: string,
  folder: 'INBOX' | 'SENT',
  fallbackDate: Date,
): RawEmail {
  const headers: Record<string, string> = {};
  for (const [k, v] of p.headers) {
    if (typeof v === 'string') headers[k] = v;
    else if (Array.isArray(v)) headers[k] = v.filter((x) => typeof x === 'string').join('\n');
    // the parser folds every List-* header into one `list` object: keep which ones were present
    else if (k === 'list' && v && typeof v === 'object')
      for (const sub of Object.keys(v)) headers[`list-${sub.toLowerCase()}`] = '1';
  }
  const from = toAddresses(p.from)[0] ?? { address: 'unknown@invalid' };
  return {
    providerMsgId,
    messageId: (p.messageId ?? `<${providerMsgId}@generated>`).replace(/^<|>$/g, ''),
    inReplyTo: p.inReplyTo?.replace(/^<|>$/g, ''),
    references: (Array.isArray(p.references)
      ? p.references
      : p.references
        ? [p.references]
        : []
    ).map((r) => r.replace(/^<|>$/g, '')),
    from,
    to: toAddresses(p.to),
    cc: toAddresses(p.cc),
    subject: p.subject ?? '(no subject)',
    bodyText: p.text ?? '',
    bodyHtml: typeof p.html === 'string' ? p.html : undefined,
    receivedAt: p.date ?? fallbackDate,
    folder,
    headers,
    attachments: (p.attachments ?? []).map((a) => ({
      fileName: a.filename ?? 'attachment',
      mime: a.contentType,
      size: a.size,
      contentId: a.cid,
      content: a.content,
    })),
  };
}

/**
 * Zoho Mail REST client (doc 05 section 2, data centre zoho.in). OAuth through simple-oauth2; refresh tokens are kept
 * AES-GCM encrypted. Messages are fetched as original RFC 822 source and parsed with mailparser, so threading headers
 * and attachments come from one call. Endpoint shapes follow the Zoho Mail API documentation and must be re-verified
 * against the live API when the client credentials arrive (Q-25).
 */
@Injectable()
export class ZohoMailProvider implements MailProvider {
  readonly kind = 'ZOHO_API' as const;
  private readonly logger = new Logger(ZohoMailProvider.name);
  private readonly http: AxiosInstance;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly box: SecretBox,
  ) {
    this.http = axios.create({ timeout: 20_000 });
    axiosRetry(this.http, {
      retries: 2,
      retryCondition: (e) => !e.response || e.response.status >= 500,
      retryDelay: axiosRetry.exponentialDelay,
    });
  }

  private get dc(): string {
    return this.config.get('ZOHO_DC', { infer: true });
  }
  private get accountsBase(): string {
    return (
      this.config.get('ZOHO_ACCOUNTS_BASE_URL', { infer: true }) ??
      `https://accounts.zoho.${this.dc}`
    );
  }
  private get apiBase(): string {
    return (
      this.config.get('ZOHO_API_BASE_URL', { infer: true }) ?? `https://mail.zoho.${this.dc}/api`
    ).replace(/\/$/, '');
  }

  private oauth(): AuthorizationCode {
    const id = this.config.get('ZOHO_CLIENT_ID', { infer: true });
    const secret = this.config.get('ZOHO_CLIENT_SECRET', { infer: true });
    if (!id || !secret) throw new MailProviderError('UNAVAILABLE', 'Zoho client is not configured');
    return new AuthorizationCode({
      client: { id, secret },
      auth: {
        tokenHost: this.accountsBase,
        tokenPath: '/oauth/v2/token',
        authorizePath: '/oauth/v2/auth',
      },
      options: { authorizationMethod: 'body' },
    });
  }

  authUrl(state: string): string {
    return this.oauth().authorizeURL({
      redirect_uri: this.config.get('ZOHO_REDIRECT_URI', { infer: true }),
      scope: SCOPES,
      state,
      // Zoho: offline access and a consent prompt so a refresh token is always issued
      access_type: 'offline',
      prompt: 'consent',
    } as never);
  }

  async connect(code: string): Promise<ConnectedAccount> {
    const token = await this.oauth().getToken({
      code,
      redirect_uri: this.config.get('ZOHO_REDIRECT_URI', { infer: true }) ?? '',
      scope: SCOPES,
    });
    const t = token.token as { access_token: string; refresh_token?: string; expires_in?: number };
    if (!t.refresh_token) throw new MailProviderError('AUTH', 'No refresh token issued');
    const res = await this.http.get(`${this.apiBase}/accounts`, {
      headers: { Authorization: `Zoho-oauthtoken ${t.access_token}` },
    });
    const acc = (res.data?.data?.[0] ?? {}) as {
      accountId?: string;
      primaryEmailAddress?: string;
      mailboxAddress?: string;
    };
    const address = (acc.primaryEmailAddress ?? acc.mailboxAddress ?? '').toLowerCase();
    if (!address || !acc.accountId) throw new MailProviderError('AUTH', 'Zoho returned no mailbox');
    return {
      address,
      providerAccountId: String(acc.accountId),
      accessToken: t.access_token,
      refreshToken: t.refresh_token,
      expiresAt: new Date(Date.now() + (t.expires_in ?? 3600) * 1000),
    };
  }

  /** A valid access token: the stored one while it has 2 minutes left, else refreshed and re-stored encrypted. */
  private async accessToken(account: EmailAccount): Promise<string> {
    if (
      account.accessTokenEnc &&
      account.tokenExpiresAt &&
      account.tokenExpiresAt.getTime() - Date.now() > 120_000
    )
      return this.box.decrypt(account.accessTokenEnc);
    if (!account.refreshTokenEnc) throw new MailProviderError('AUTH', 'No refresh token');
    try {
      const refreshed = await this.oauth()
        .createToken({ refresh_token: this.box.decrypt(account.refreshTokenEnc) })
        .refresh();
      const t = refreshed.token as { access_token: string; expires_in?: number };
      const expiresAt = new Date(Date.now() + (t.expires_in ?? 3600) * 1000);
      await this.prisma.emailAccount.update({
        where: { id: account.id },
        data: { accessTokenEnc: this.box.encrypt(t.access_token), tokenExpiresAt: expiresAt },
      });
      return t.access_token;
    } catch (e) {
      throw new MailProviderError('AUTH', `Token refresh failed: ${(e as Error).message}`);
    }
  }

  private async call<T>(
    account: EmailAccount,
    fn: (h: { Authorization: string }) => Promise<T>,
  ): Promise<T> {
    const token = await this.accessToken(account);
    try {
      return await fn({ Authorization: `Zoho-oauthtoken ${token}` });
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status;
      if (status === 401) throw new MailProviderError('AUTH', 'Zoho rejected the token');
      if (status === 429) throw new MailProviderError('RATE_LIMIT', 'Zoho rate limit');
      throw new MailProviderError('UNAVAILABLE', (e as Error).message);
    }
  }

  private async folderIds(account: EmailAccount): Promise<{ inbox?: string; sent?: string }> {
    const res = await this.call(account, (h) =>
      this.http.get(`${this.apiBase}/accounts/${account.zohoAccountId}/folders`, { headers: h }),
    );
    const out: { inbox?: string; sent?: string } = {};
    for (const f of (res.data?.data ?? []) as {
      folderId: string;
      folderType?: string;
      folderName?: string;
    }[]) {
      const t = (f.folderType ?? f.folderName ?? '').toLowerCase();
      if (t === 'inbox') out.inbox = String(f.folderId);
      if (t === 'sent') out.sent = String(f.folderId);
    }
    return out;
  }

  async fetchNew(
    account: EmailAccount,
    cursor: Record<string, unknown> | null,
    sinceDays: number,
  ): Promise<FetchResult> {
    if (!account.zohoAccountId) throw new MailProviderError('AUTH', 'Account not linked');
    const folders = await this.folderIds(account);
    const since = Number(cursor?.['sinceMs'] ?? Date.now() - sinceDays * 86_400_000);
    let newest = since;
    const messages: RawEmail[] = [];
    for (const [name, id] of [
      ['INBOX', folders.inbox],
      ['SENT', folders.sent],
    ] as const) {
      if (!id) continue;
      const res = await this.call(account, (h) =>
        this.http.get(`${this.apiBase}/accounts/${account.zohoAccountId}/messages/view`, {
          headers: h,
          params: { folderId: id, start: 1, limit: PAGE, sortBy: 'date', sortorder: false },
        }),
      );
      const rows = (res.data?.data ?? []) as { messageId: string; receivedTime?: string }[];
      for (const row of rows.reverse()) {
        const at = Number(row.receivedTime ?? 0);
        if (at && at <= since) continue;
        const raw = await this.call(account, (h) =>
          this.http.get(
            `${this.apiBase}/accounts/${account.zohoAccountId}/folders/${id}/messages/${row.messageId}/originalmessage`,
            { headers: h },
          ),
        );
        const source = String(raw.data?.data?.content ?? raw.data?.data ?? '');
        const parsed = await simpleParser(source);
        messages.push(
          fromParsed(parsed, String(row.messageId), name, at ? new Date(at) : new Date()),
        );
        if (at > newest) newest = at;
      }
    }
    messages.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
    return { messages, cursor: { sinceMs: newest }, deletedProviderIds: [] };
  }

  async send(account: EmailAccount, mail: OutgoingMail): Promise<SentInfo> {
    const res = await this.call(account, (h) =>
      this.http.post(
        `${this.apiBase}/accounts/${account.zohoAccountId}/messages`,
        {
          fromAddress: mail.from,
          toAddress: mail.to.join(','),
          ccAddress: mail.cc.join(','),
          subject: mail.subject,
          content: mail.html,
          mailFormat: 'html',
          inReplyTo: mail.inReplyTo ? `<${mail.inReplyTo}>` : undefined,
          references: mail.references.map((r) => `<${r}>`).join(' ') || undefined,
        },
        { headers: h },
      ),
    );
    const id = String(res.data?.data?.messageId ?? '');
    if (!id) throw new MailProviderError('REJECTED', 'Zoho did not confirm the message');
    this.logger.log(`sent via Zoho from ${account.address}`);
    return {
      providerMsgId: id,
      messageId: `zoho-${id}@${account.address.split('@')[1] ?? 'zoho'}`,
    };
  }
}
