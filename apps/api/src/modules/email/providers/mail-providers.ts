import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailAccount } from '@prisma/client';
import type { Env } from '../../../config/env.schema';
import { AppException } from '../../../common/exceptions/app.exception';
import { ImapSmtpProvider } from './imap.provider';
import { MailProvider } from './mail-provider';
import { ZohoMailProvider } from './zoho.provider';

/**
 * Picks the provider of an account. Zoho is off until ZOHO_ENABLED and the client credentials exist (Q-25); the
 * IMAP/SMTP fallback needs EMAIL_FALLBACK_IMAP. Not configured = `PROVIDER_UNAVAILABLE` and everything else keeps
 * working. Tests install a fake with `override`.
 */
@Injectable()
export class MailProviders {
  private readonly overrides = new Map<string, MailProvider>();

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly zoho: ZohoMailProvider,
    private readonly imap: ImapSmtpProvider,
  ) {}

  override(kind: 'ZOHO_API' | 'IMAP_SMTP', provider: MailProvider | null): void {
    if (provider) this.overrides.set(kind, provider);
    else this.overrides.delete(kind);
  }

  zohoConfigured(): boolean {
    return (
      this.overrides.has('ZOHO_API') ||
      (this.config.get('ZOHO_ENABLED', { infer: true }) &&
        !!this.config.get('ZOHO_CLIENT_ID', { infer: true }) &&
        !!this.config.get('ZOHO_CLIENT_SECRET', { infer: true }))
    );
  }

  imapAllowed(): boolean {
    return (
      this.overrides.has('IMAP_SMTP') || this.config.get('EMAIL_FALLBACK_IMAP', { infer: true })
    );
  }

  /** Throws PROVIDER_UNAVAILABLE when the provider of this kind is not configured. */
  byKind(kind: 'ZOHO_API' | 'IMAP_SMTP'): MailProvider {
    const o = this.overrides.get(kind);
    if (o) return o;
    if (kind === 'ZOHO_API') {
      if (!this.zohoConfigured()) throw new AppException('PROVIDER_UNAVAILABLE');
      return this.zoho;
    }
    if (!this.imapAllowed()) throw new AppException('PROVIDER_UNAVAILABLE');
    return this.imap;
  }

  forAccount(account: Pick<EmailAccount, 'provider'>): MailProvider {
    return this.byKind(account.provider);
  }

  /** SMTP fallback for sending when the primary provider is down and the mailbox has SMTP credentials. */
  smtpFallback(account: Pick<EmailAccount, 'smtpHost' | 'passwordEnc'>): MailProvider | null {
    if (!account.smtpHost || !account.passwordEnc || !this.imapAllowed()) return null;
    return this.overrides.get('IMAP_SMTP') ?? this.imap;
  }
}
