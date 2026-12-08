import type { EmailAccount } from '@prisma/client';

export interface MailAddress {
  address: string;
  name?: string;
}

export interface RawAttachment {
  fileName: string;
  mime: string;
  size: number;
  contentId?: string;
  content: Buffer;
}

/** One message as read from a mailbox, provider-neutral. */
export interface RawEmail {
  /** Provider's own id (unique per account): the idempotency key of the sync. */
  providerMsgId: string;
  messageId: string;
  inReplyTo?: string;
  references: string[];
  from: MailAddress;
  to: MailAddress[];
  cc: MailAddress[];
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  receivedAt: Date;
  folder: 'INBOX' | 'SENT';
  headers: Record<string, string>;
  attachments: RawAttachment[];
}

export interface FetchResult {
  messages: RawEmail[];
  /** New cursor, stored with the messages. */
  cursor: Record<string, unknown>;
  /** Provider ids of messages deleted at source since the last sync. */
  deletedProviderIds: string[];
}

export interface OutgoingMail {
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  html: string;
  inReplyTo?: string;
  references: string[];
  attachments: { fileName: string; mime: string; content: Buffer }[];
  /** Extra headers (the automatic acknowledgement sets `Auto-Submitted`); providers that cannot set them ignore this. */
  headers?: Record<string, string>;
}

export interface SentInfo {
  providerMsgId: string;
  messageId: string;
}

export interface ConnectedAccount {
  address: string;
  providerAccountId?: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

export class MailProviderError extends Error {
  constructor(
    readonly code: 'AUTH' | 'RATE_LIMIT' | 'UNAVAILABLE' | 'REJECTED',
    message: string,
  ) {
    super(message);
  }
}

/** Provider interface of doc 05 section 2.1: Zoho API, IMAP/SMTP fallback and the in-memory fake share it. */
export interface MailProvider {
  readonly kind: 'ZOHO_API' | 'IMAP_SMTP';
  /** Consent URL for OAuth providers; null when the provider has no OAuth. */
  authUrl?(state: string): string;
  connect?(code: string): Promise<ConnectedAccount>;
  fetchNew(
    account: EmailAccount,
    cursor: Record<string, unknown> | null,
    sinceDays: number,
  ): Promise<FetchResult>;
  send(account: EmailAccount, mail: OutgoingMail): Promise<SentInfo>;
}
