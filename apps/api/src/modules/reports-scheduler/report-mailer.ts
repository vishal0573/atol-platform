import { Logger, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { Env } from '../../config/env.schema';

export interface ReportMail {
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
}

/** Outbound mail for scheduled reports. The default sends through the system SMTP; tests replace it with a recorder. */
export interface ReportMailer {
  /** false when no system SMTP is configured: recipients are then recorded as skipped (NO_SMTP). */
  readonly enabled: boolean;
  send(mail: ReportMail): Promise<void>;
}

export const REPORT_MAILER = Symbol('REPORT_MAILER');

export const reportMailerProvider: Provider = {
  provide: REPORT_MAILER,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>): ReportMailer => {
    const smtp = config.get('SYSTEM_SMTP_URL', { infer: true });
    const from = config.get('SYSTEM_MAIL_FROM', { infer: true });
    const log = new Logger('ReportMailer');
    if (!smtp)
      log.warn('SYSTEM_SMTP_URL is empty: scheduled reports are generated but not emailed');
    const transport = smtp ? createTransport(smtp) : null;
    return {
      enabled: !!transport,
      async send(mail) {
        if (!transport) throw new Error('NO_SMTP');
        await transport.sendMail({ from, ...mail });
      },
    };
  },
};
