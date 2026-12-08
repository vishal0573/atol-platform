import { Injectable } from '@nestjs/common';
import type { EmailAccount } from '@prisma/client';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { createTransport } from 'nodemailer';
import { SecretBox } from '../secret-box';
import { fromParsed } from './zoho.provider';
import {
  FetchResult,
  MailProvider,
  MailProviderError,
  OutgoingMail,
  RawEmail,
  SentInfo,
} from './mail-provider';

/** IMAP/SMTP fallback (doc 05 section 2.1: imapflow + mailparser + nodemailer, app password). Same interface as Zoho. */
@Injectable()
export class ImapSmtpProvider implements MailProvider {
  readonly kind = 'IMAP_SMTP' as const;

  constructor(private readonly box: SecretBox) {}

  private creds(account: EmailAccount) {
    if (!account.imapHost || !account.passwordEnc)
      throw new MailProviderError('AUTH', 'IMAP host or password missing');
    return {
      host: account.imapHost,
      user: account.address,
      pass: this.box.decrypt(account.passwordEnc),
    };
  }

  async fetchNew(
    account: EmailAccount,
    cursor: Record<string, unknown> | null,
    sinceDays: number,
  ): Promise<FetchResult> {
    const { host, user, pass } = this.creds(account);
    const client = new ImapFlow({
      host,
      port: 993,
      secure: true,
      auth: { user, pass },
      logger: false,
    });
    const messages: RawEmail[] = [];
    const next: Record<string, unknown> = { ...(cursor ?? {}) };
    try {
      await client.connect();
      for (const [folder, path] of [
        ['INBOX', 'INBOX'],
        ['SENT', 'Sent'],
      ] as const) {
        let lock;
        try {
          lock = await client.getMailboxLock(path);
        } catch {
          continue;
        }
        try {
          const lastUid = Number(cursor?.[`uid_${folder}`] ?? 0);
          const range = lastUid ? `${lastUid + 1}:*` : '1:*';
          const since = new Date(Date.now() - sinceDays * 86_400_000);
          let maxUid = lastUid;
          for await (const msg of client.fetch(
            range,
            { uid: true, source: true, internalDate: true },
            { uid: true },
          )) {
            if (msg.uid <= lastUid) continue;
            maxUid = Math.max(maxUid, msg.uid);
            const date = msg.internalDate ? new Date(msg.internalDate) : new Date();
            if (!lastUid && date < since) continue;
            messages.push(
              fromParsed(
                await simpleParser(msg.source as Buffer),
                `${folder}:${msg.uid}`,
                folder,
                date,
              ),
            );
          }
          next[`uid_${folder}`] = maxUid;
        } finally {
          lock.release();
        }
      }
    } catch (e) {
      throw new MailProviderError('UNAVAILABLE', (e as Error).message);
    } finally {
      await client.logout().catch(() => undefined);
    }
    messages.sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
    return { messages, cursor: next, deletedProviderIds: [] };
  }

  async send(account: EmailAccount, mail: OutgoingMail): Promise<SentInfo> {
    if (!account.smtpHost || !account.passwordEnc)
      throw new MailProviderError('UNAVAILABLE', 'SMTP is not configured for this mailbox');
    const transport = createTransport({
      host: account.smtpHost,
      port: 465,
      secure: true,
      auth: { user: account.address, pass: this.box.decrypt(account.passwordEnc) },
    });
    try {
      const info = await transport.sendMail({
        from: mail.from,
        to: mail.to,
        cc: mail.cc,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: mail.headers,
        inReplyTo: mail.inReplyTo ? `<${mail.inReplyTo}>` : undefined,
        references: mail.references.map((r) => `<${r}>`),
        attachments: mail.attachments.map((a) => ({
          filename: a.fileName,
          contentType: a.mime,
          content: a.content,
        })),
      });
      const id = String(info.messageId).replace(/^<|>$/g, '');
      return { providerMsgId: `SENT:smtp-${id}`, messageId: id };
    } catch (e) {
      throw new MailProviderError('UNAVAILABLE', (e as Error).message);
    }
  }
}
