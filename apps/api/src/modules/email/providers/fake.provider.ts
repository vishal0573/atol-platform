import type { EmailAccount } from '@prisma/client';
import {
  FetchResult,
  MailProvider,
  MailProviderError,
  OutgoingMail,
  RawEmail,
  SentInfo,
  ConnectedAccount,
} from './mail-provider';

/** In-memory mailbox for tests and local demos (`MailProviders.override`). */
export class FakeMailProvider implements MailProvider {
  kind: 'ZOHO_API' | 'IMAP_SMTP' = 'ZOHO_API';
  readonly mailboxes = new Map<string, RawEmail[]>();
  readonly sent: OutgoingMail[] = [];
  deleted: string[] = [];
  failFetch: MailProviderError | null = null;
  failSend: MailProviderError | null = null;
  private seq = 0;

  push(address: string, mail: RawEmail): void {
    const list = this.mailboxes.get(address) ?? [];
    list.push(mail);
    this.mailboxes.set(address, list);
  }

  authUrl(state: string): string {
    return `https://fake.example/oauth?state=${encodeURIComponent(state)}`;
  }

  async connect(code: string): Promise<ConnectedAccount> {
    return {
      address: code.includes('@') ? code : `${code}@atol.local`,
      providerAccountId: `fake-${code}`,
      accessToken: 'fake-access',
      refreshToken: 'fake-refresh',
      expiresAt: new Date(Date.now() + 3_600_000),
    };
  }

  async fetchNew(
    account: EmailAccount,
    cursor: Record<string, unknown> | null,
  ): Promise<FetchResult> {
    if (this.failFetch) throw this.failFetch;
    const list = this.mailboxes.get(account.address) ?? [];
    const from = Number(cursor?.['index'] ?? 0);
    const deletedProviderIds = this.deleted;
    this.deleted = [];
    return { messages: list.slice(from), cursor: { index: list.length }, deletedProviderIds };
  }

  async send(account: EmailAccount, mail: OutgoingMail): Promise<SentInfo> {
    if (this.failSend) throw this.failSend;
    this.sent.push(mail);
    const n = ++this.seq;
    return { providerMsgId: `fake-sent-${n}`, messageId: `fake-sent-${n}@atol.local` };
  }
}
